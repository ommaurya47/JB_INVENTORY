"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/guard";
import { calculateDispatchAmounts } from "@/lib/dispatch-calc";
import { formatINR, formatNumber, todayISO } from "@/lib/format";
import { isValidGstNo, normaliseGstNo } from "@/lib/gst";
import {
  addDays,
  calculateGst,
  DEFAULT_REMINDER_INTERVAL_DAYS,
  DEFAULT_REMINDER_START_DAYS,
  MAX_REMINDER_DAYS,
  RECEIPT_DUE_DAYS,
} from "@/lib/receipts";
import { getProductById, getFinishedPiecesFor } from "@/lib/services/product";
import {
  createDispatch,
  createDispatchPayment,
  deleteDispatch,
  deleteDispatchPayment,
  getDispatchById,
  markDispatchReminded,
  updateDispatch,
  type DispatchInput,
  type DispatchChannel,
} from "@/lib/services/dispatch";

const optionalPositiveInt = z.preprocess(
  (value) => (value === "" || value === null || value === undefined ? undefined : value),
  z.coerce.number().int().positive().optional(),
);

const optionalNonNegative = z.preprocess(
  (value) => (value === "" || value === null || value === undefined ? undefined : value),
  z.coerce.number().nonnegative().max(1_000_000_000).optional(),
);

const optionalDate = z.preprocess(
  (value) => (value === "" || value === null || value === undefined ? undefined : value),
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid due date.")
    .refine((value) => !Number.isNaN(Date.parse(value)), "Choose a valid due date.")
    .optional(),
);

const optionalText = (max: number, message: string) =>
  z.preprocess(
    (value) => (value === null || value === undefined ? "" : value),
    z.string().trim().max(max, message),
  );

const optionalGstNo = z.preprocess(
  (value) => (value === null || value === undefined ? "" : value),
  z
    .string()
    .trim()
    .max(20, "GST number is too long.")
    .transform((value) => normaliseGstNo(value))
    .refine((value) => value === null || isValidGstNo(value), {
      message: "Enter a valid 15-character GST number, e.g. 27AAPFU0939F1ZV.",
    }),
);

const optionalBoxCount = z.preprocess(
  (value) => (value === "" || value === null || value === undefined ? undefined : value),
  z.coerce
    .number()
    .int("Boxes must be a whole number.")
    .min(1, "Boxes must be at least 1.")
    .max(1_000_000, "That box count looks too high.")
    .optional(),
);

const defaultedInt = (
  fallback: number,
  min: number,
  max: number,
  message: string,
) =>
  z.preprocess(
    (value) => (value === "" || value === null || value === undefined ? fallback : value),
    z.coerce.number().int(message).min(min, message).max(max, message),
  );

const dispatchSchema = z.object({
  id: optionalPositiveInt,
  dispatchDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid dispatch date.")
    .refine((value) => !Number.isNaN(Date.parse(value)), "Choose a valid dispatch date."),
  recipient: z
    .string()
    .trim()
    .min(1, "Enter who received the dispatch.")
    .max(160, "Recipient name is too long."),
  recipientGstNo: optionalGstNo,
  recipientAddress: z.string().trim().max(500, "Address is too long.").optional(),
  boxCount: optionalBoxCount,
  productId: z.coerce.number().int().positive("Choose a product."),
  micron: z.coerce
    .number()
    .int("Micron must be a whole number.")
    .min(1, "Micron must be at least 1.")
    .max(10000, "Micron looks too high."),
  quantity: z.coerce
    .number()
    .int("Quantity must be a whole number of pieces.")
    .positive("Enter how many pieces were dispatched.")
    .max(1_000_000_000, "That quantity is too large."),
  channel: z.enum(["sale", "wholesale"], "Choose sale or wholesale."),
  ratePerPiece: optionalNonNegative,
  baseAmount: z.preprocess(
    (value) => (value === "" || value === null || value === undefined ? undefined : value),
    z.coerce.number().nonnegative().max(1_000_000_000_000).optional(),
  ),
  gstPct: z.preprocess(
    (value) => (value === "" || value === null || value === undefined ? 18 : value),
    z.coerce
      .number()
      .min(0, "GST cannot be negative.")
      .max(100, "GST cannot exceed 100%."),
  ),
  dueDate: optionalDate,
  reminderStartDays: defaultedInt(
    DEFAULT_REMINDER_START_DAYS,
    0,
    MAX_REMINDER_DAYS,
    `Reminders must start within ${MAX_REMINDER_DAYS} days of the dispatch date.`,
  ),
  reminderIntervalDays: defaultedInt(
    DEFAULT_REMINDER_INTERVAL_DAYS,
    1,
    MAX_REMINDER_DAYS,
    `Repeat reminders must be every 1 to ${MAX_REMINDER_DAYS} days.`,
  ),
  notes: z.string().trim().max(1000, "Notes are too long.").optional(),
});

const paymentSchema = z.object({
  dispatchId: z.coerce.number().int().positive("Choose a valid dispatch."),
  paymentDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid payment date.")
    .refine((value) => !Number.isNaN(Date.parse(value)), "Choose a valid payment date."),
  amount: z.coerce
    .number()
    .positive("Enter a payment amount greater than zero.")
    .max(1_000_000_000, "That amount is too large."),
  method: z.enum(["cash", "upi", "neft", "rtgs", "cheque"], "Choose a payment method."),
  reference: optionalText(100, "Reference is too long."),
  notes: optionalText(500, "Notes are too long."),
  returnTo: optionalText(300, "Invalid return path."),
});

function redirectWith(path: string, kind: "ok" | "error", message: string): never {
  const separator = path.includes("?") ? "&" : "?";
  redirect(`${path}${separator}${kind}=${encodeURIComponent(message)}`);
}

function backToForm(id: number | undefined, message: string): never {
  redirectWith(id ? `/dispatch/${id}/edit` : "/dispatch/new", "error", message);
}

export async function saveDispatchAction(formData: FormData): Promise<void> {
  const user = await requireUser();

  const idValue = Number(formData.get("id"));
  const id = Number.isInteger(idValue) && idValue > 0 ? idValue : undefined;

  const parsed = dispatchSchema.safeParse({
    id: formData.get("id"),
    dispatchDate: formData.get("dispatchDate"),
    recipient: formData.get("recipient"),
    recipientGstNo: formData.get("recipientGstNo"),
    recipientAddress: formData.get("recipientAddress"),
    boxCount: formData.get("boxCount"),
    productId: formData.get("productId"),
    micron: formData.get("micron"),
    quantity: formData.get("quantity"),
    channel: formData.get("channel"),
    ratePerPiece: formData.get("ratePerPiece"),
    baseAmount: formData.get("baseAmount"),
    gstPct: formData.get("gstPct"),
    dueDate: formData.get("dueDate"),
    reminderStartDays: formData.get("reminderStartDays"),
    reminderIntervalDays: formData.get("reminderIntervalDays"),
    notes: formData.get("notes") ?? "",
  });

  if (!parsed.success) {
    backToForm(id, parsed.error.issues[0]?.message ?? "Check the form and try again.");
  }

  const data = parsed.data;
  const existing = id ? await getDispatchById(id) : null;
  if (id && !existing) {
    redirectWith("/dispatch", "error", "That dispatch no longer exists.");
  }

  const product = await getProductById(data.productId);
  if (!product) {
    backToForm(id, "That product no longer exists.");
  }

  if (!product.active && (!existing || existing.productId !== product.id)) {
    backToForm(id, "That product is archived. Restore it before dispatching it.");
  }

  const variant = product.variants.find((item) => item.micron === data.micron);
  if (!variant) {
    backToForm(id, `${product.name} does not have a ${data.micron} micron size.`);
  }

  const available = await getFinishedPiecesFor(product.id, variant.micron, {
    excludeDispatchId: id,
  });

  if (available + 0.0005 < data.quantity) {
    backToForm(
      id,
      available > 0
        ? `Only ${formatNumber(available)} pieces of ${product.name} ${variant.micron} µm are available.`
        : `No finished stock is available for ${product.name} ${variant.micron} µm. Record production first.`,
    );
  }

  const money = calculateDispatchAmounts({
    quantity: data.quantity,
    ratePerPiece: data.ratePerPiece ?? null,
    amount: data.baseAmount ?? null,
  });
  const gst = calculateGst(money.amount, data.gstPct);
  const dueDate = data.dueDate ?? addDays(data.dispatchDate, RECEIPT_DUE_DAYS);

  if (dueDate < data.dispatchDate) {
    backToForm(id, "The due date cannot be before the dispatch date.");
  }

  if (addDays(data.dispatchDate, data.reminderStartDays) > dueDate) {
    backToForm(id, "The first reminder must fall on or before the due date.");
  }

  const input: DispatchInput = {
    dispatchDate: data.dispatchDate,
    recipient: data.recipient,
    recipientGstNo: data.recipientGstNo ?? null,
    recipientAddress:
      data.recipientAddress && data.recipientAddress.length > 0
        ? data.recipientAddress
        : null,
    boxCount: data.boxCount ?? null,
    productId: product.id,
    productName: product.name,
    micron: variant.micron,
    pieceWeightG: variant.weightG,
    quantity: data.quantity,
    channel: data.channel as DispatchChannel,
    ratePerPiece: money.ratePerPiece,
    baseAmount: gst.baseAmount,
    gstPct: data.gstPct,
    gstAmount: gst.gstAmount,
    amount: gst.totalAmount,
    dueDate,
    reminderStartDays: data.reminderStartDays,
    reminderIntervalDays: data.reminderIntervalDays,
    notes: data.notes && data.notes.length > 0 ? data.notes : null,
    createdBy: user.id,
  };

  if (id) {
    await updateDispatch(id, input);
    revalidateDispatchPaths();
    redirectWith("/dispatch", "ok", "Dispatch updated. Finished stock has been recalculated.");
  }

  await createDispatch(input);
  revalidateDispatchPaths();
  redirectWith(
    "/dispatch",
    "ok",
    `Dispatch saved. ${formatNumber(data.quantity)} pieces removed from finished stock.`,
  );
}

export async function deleteDispatchAction(formData: FormData): Promise<void> {
  await requireUser();

  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    redirectWith("/dispatch", "error", "That dispatch could not be found.");
  }

  const existing = await getDispatchById(id);
  if (!existing) {
    redirectWith("/dispatch", "error", "That dispatch no longer exists.");
  }

  await deleteDispatch(id);
  revalidateDispatchPaths();
  redirectWith(
    "/dispatch",
    "ok",
    "Dispatch deleted. Finished pieces were returned to stock.",
  );
}

export async function addDispatchPaymentAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const returnTo = safeDispatchReturnTo(formData.get("returnTo"));

  const parsed = paymentSchema.safeParse({
    dispatchId: formData.get("dispatchId"),
    paymentDate: formData.get("paymentDate"),
    amount: formData.get("amount"),
    method: formData.get("method"),
    reference: formData.get("reference"),
    notes: formData.get("notes"),
    returnTo: formData.get("returnTo"),
  });

  if (!parsed.success) {
    redirectWith(
      returnTo,
      "error",
      parsed.error.issues[0]?.message ?? "Check the payment and try again.",
    );
  }

  const data = parsed.data;
  const dispatch = await getDispatchById(data.dispatchId);
  if (!dispatch) {
    redirectWith(returnTo, "error", "That dispatch no longer exists.");
  }
  if (dispatch.amount === null) {
    redirectWith(returnTo, "error", "Enter the amount before GST before recording a payment.");
  }
  if (dispatch.outstandingAmount <= 0.005) {
    redirectWith(returnTo, "error", "Payment has already been received in full.");
  }
  if (data.amount > dispatch.outstandingAmount + 0.005) {
    redirectWith(
      returnTo,
      "error",
      `Payment is more than the amount still to receive (${formatINR(dispatch.outstandingAmount)}).`,
    );
  }

  await createDispatchPayment({
    dispatchId: data.dispatchId,
    paymentDate: data.paymentDate,
    amount: data.amount,
    method: data.method,
    reference: data.reference && data.reference.length > 0 ? data.reference : null,
    notes: data.notes && data.notes.length > 0 ? data.notes : null,
    createdBy: user.id,
  });

  revalidateDispatchPaths();
  redirectWith(
    returnTo,
    "ok",
    `Payment of ${formatINR(data.amount)} recorded. The amount still to receive has been updated.`,
  );
}

export async function deleteDispatchPaymentAction(formData: FormData): Promise<void> {
  await requireUser();

  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    redirectWith("/dispatch", "error", "That payment could not be found.");
  }

  const dispatchId = await deleteDispatchPayment(id);
  revalidateDispatchPaths();

  if (!dispatchId) {
    redirectWith("/dispatch", "error", "That payment no longer exists.");
  }

  redirectWith(
    `/dispatch/${dispatchId}/edit`,
    "ok",
    "Payment removed. The amount still to receive has been recalculated.",
  );
}

export async function markReminderAction(formData: FormData): Promise<void> {
  await requireUser();

  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    redirectWith("/dispatch", "error", "That dispatch could not be found.");
  }

  const dispatch = await getDispatchById(id);
  if (!dispatch) {
    redirectWith("/dispatch", "error", "That dispatch no longer exists.");
  }

  await markDispatchReminded(id, todayISO());
  revalidateDispatchPaths();
  redirectWith(
    "/dispatch",
    "ok",
    `Reminder marked for ${dispatch.recipient}. The next reminder follows your repeat schedule.`,
  );
}

function safeDispatchReturnTo(value: FormDataEntryValue | null): string {
  const raw = typeof value === "string" ? value : "";
  return raw.startsWith("/dispatch") && !raw.startsWith("/dispatch//")
    ? raw
    : "/dispatch";
}

function revalidateDispatchPaths(): void {
  revalidatePath("/dispatch");
  revalidatePath("/inventory");
  revalidatePath("/dashboard");
  revalidatePath("/products");
  revalidatePath("/production");
}
