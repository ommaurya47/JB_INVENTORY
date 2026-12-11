"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/guard";
import { getDb } from "@/lib/db";
import { formatINR, todayISO } from "@/lib/format";
import {
  addDays,
  calculateGst,
  DEFAULT_REMINDER_INTERVAL_DAYS,
  DEFAULT_REMINDER_START_DAYS,
  MAX_REMINDER_DAYS,
  RECEIPT_DUE_DAYS,
} from "@/lib/receipts";
import {
  createReceipt,
  createReceiptPayment,
  deleteReceipt,
  deleteReceiptPayment,
  getMaterialStock,
  getReceiptById,
  markReceiptReminded,
  updateReceipt,
  type ReceiptInput,
} from "@/lib/services/material";

const optionalPositiveInt = z.preprocess(
  (value) => (value === "" || value === null || value === undefined ? undefined : value),
  z.coerce.number().int().positive().optional(),
);

const optionalNonNegative = z.preprocess(
  (value) => (value === "" || value === null || value === undefined ? undefined : value),
  z.coerce.number().nonnegative().max(1_000_000_000).optional(),
);

const optionalRollCount = z.preprocess(
  (value) => (value === "" || value === null || value === undefined ? undefined : value),
  z.coerce
    .number()
    .int("Roll count must be a whole number.")
    .min(1, "Roll count must be at least 1.")
    .max(1_000_000, "Roll count looks too high.")
    .optional(),
);

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date.")
  .refine((value) => !Number.isNaN(Date.parse(value)), "Choose a valid date.");

const optionalDateString = z.preprocess(
  (value) => (value === "" || value === null || value === undefined ? undefined : value),
  dateString.optional(),
);

const optionalText = (max: number, message: string) =>
  z.preprocess(
    (value) => (value === null || value === undefined ? undefined : value),
    z.string().trim().max(max, message).optional(),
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

const receiptSchema = z.object({
  id: optionalPositiveInt,
  receiptDate: dateString,
  billNo: z.string().trim().min(1, "Enter the bill number.").max(100, "Bill number is too long."),
  supplierId: optionalPositiveInt,
  materialTypeId: z.coerce.number().int().positive("Choose the material type."),
  micron: z.coerce
    .number()
    .int("Micron must be a whole number.")
    .min(1, "Micron must be at least 1.")
    .max(10000, "Micron looks too high."),
  rollCount: optionalRollCount,
  weight: z.coerce
    .number()
    .positive("Enter a weight greater than zero.")
    .max(5_000_000, "That weight is too large."),
  unit: z.enum(["kg", "ton"], "Choose kg or ton."),
  ratePerKg: optionalNonNegative,
  baseAmount: optionalNonNegative,
  gstPct: z.preprocess(
    (value) => (value === "" || value === null || value === undefined ? 18 : value),
    z.coerce
      .number()
      .min(0, "GST cannot be negative.")
      .max(100, "GST cannot exceed 100%."),
  ),
  dueDate: optionalDateString,
  reminderStartDays: defaultedInt(
    DEFAULT_REMINDER_START_DAYS,
    0,
    MAX_REMINDER_DAYS,
    `Reminders must start within ${MAX_REMINDER_DAYS} days of the bill date.`,
  ),
  reminderIntervalDays: defaultedInt(
    DEFAULT_REMINDER_INTERVAL_DAYS,
    1,
    MAX_REMINDER_DAYS,
    `Repeat reminders must be every 1 to ${MAX_REMINDER_DAYS} days.`,
  ),
  notes: optionalText(1000, "Notes are too long."),
});

const typeSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter a material type name.")
    .max(60, "That name is too long."),
  returnTo: optionalText(300, "Invalid return path."),
});

const paymentSchema = z.object({
  receiptId: z.coerce.number().int().positive("Choose a valid receipt."),
  paymentDate: dateString,
  amount: z.coerce
    .number()
    .positive("Enter a payment amount greater than zero.")
    .max(1_000_000_000, "That amount is too large."),
  method: z.enum(["cash", "upi", "neft", "rtgs", "cheque"], "Choose a payment method."),
  reference: optionalText(100, "Reference is too long."),
  notes: optionalText(500, "Notes are too long."),
  returnTo: optionalText(300, "Invalid return path."),
});

const round2 = (value: number) => Math.round(value * 100) / 100;
const round3 = (value: number) => Math.round(value * 1000) / 1000;

function redirectWith(path: string, kind: "ok" | "error", message: string): never {
  const separator = path.includes("?") ? "&" : "?";
  redirect(`${path}${separator}${kind}=${encodeURIComponent(message)}`);
}

function safeReturnTo(value: FormDataEntryValue | null): string {
  const raw = typeof value === "string" ? value : "";
  return raw.startsWith("/material-in") && !raw.startsWith("/material-in//")
    ? raw
    : "/material-in";
}

function backToForm(id: number | undefined, message: string): never {
  const path = id ? `/material-in/${id}/edit` : "/material-in/new";
  redirectWith(path, "error", message);
}

export async function saveReceiptAction(formData: FormData): Promise<void> {
  const user = await requireUser();

  const parsed = receiptSchema.safeParse({
    id: formData.get("id"),
    receiptDate: formData.get("receiptDate"),
    billNo: formData.get("billNo"),
    supplierId: formData.get("supplierId"),
    materialTypeId: formData.get("materialTypeId"),
    micron: formData.get("micron"),
    rollCount: formData.get("rollCount"),
    weight: formData.get("weight"),
    unit: formData.get("unit"),
    ratePerKg: formData.get("ratePerKg"),
    baseAmount: formData.get("baseAmount"),
    gstPct: formData.get("gstPct"),
    dueDate: formData.get("dueDate"),
    reminderStartDays: formData.get("reminderStartDays"),
    reminderIntervalDays: formData.get("reminderIntervalDays"),
    notes: formData.get("notes"),
  });

  if (!parsed.success) {
    const id = Number(formData.get("id")) || undefined;
    backToForm(id, parsed.error.issues[0]?.message ?? "Check the form and try again.");
  }

  const data = parsed.data;
  const db = await getDb();

  const existing = data.id ? await getReceiptById(data.id) : null;
  if (data.id && !existing) {
    redirectWith("/material-in", "error", "That receipt no longer exists.");
  }

  const type = await db.query<{ id: number; active: boolean }>(
    "select id, active from material_types where id = $1 limit 1",
    [data.materialTypeId],
  );
  if (type.length === 0) {
    backToForm(data.id, "That material type no longer exists.");
  }
  if (!type[0]?.active && existing?.materialTypeId !== data.materialTypeId) {
    backToForm(data.id, "That material type has been removed. Add it again or choose another.");
  }

  if (data.supplierId) {
    const supplier = await db.query<{ id: number }>(
      "select id from suppliers where id = $1 limit 1",
      [data.supplierId],
    );
    if (supplier.length === 0) {
      backToForm(data.id, "That supplier no longer exists.");
    }
  }

  const weightKg = round3(data.unit === "ton" ? data.weight * 1000 : data.weight);
  const baseAmount =
    data.baseAmount ?? (data.ratePerKg !== undefined ? round2(data.ratePerKg * weightKg) : null);
  const ratePerKg =
    data.ratePerKg ??
    (baseAmount !== null && weightKg > 0 ? round2(baseAmount / weightKg) : null);
  const gst = calculateGst(baseAmount, data.gstPct);
  const dueDate = data.dueDate ?? addDays(data.receiptDate, RECEIPT_DUE_DAYS);

  if (dueDate < data.receiptDate) {
    backToForm(data.id, "The due date cannot be before the receipt date.");
  }

  if (addDays(data.receiptDate, data.reminderStartDays) > dueDate) {
    backToForm(data.id, "The first reminder must fall on or before the due date.");
  }

  const input: ReceiptInput = {
    receiptDate: data.receiptDate,
    billNo: data.billNo,
    supplierId: data.supplierId ?? null,
    materialTypeId: data.materialTypeId,
    micron: data.micron,
    weightKg,
    enteredUnit: data.unit,
    enteredWeight: round3(data.weight),
    rollCount: data.rollCount ?? null,
    ratePerKg: ratePerKg ?? null,
    baseAmount: gst.baseAmount,
    gstPct: data.gstPct,
    gstAmount: gst.gstAmount,
    totalAmount: gst.totalAmount,
    dueDate,
    reminderStartDays: data.reminderStartDays,
    reminderIntervalDays: data.reminderIntervalDays,
    notes: data.notes && data.notes.length > 0 ? data.notes : null,
    createdBy: user.id,
  };

  if (data.id && existing) {
    // Stock is receipts minus production. Do not let an edit reduce a stock line
    // below what production has already consumed.
    const stock = await getMaterialStock();
    const currentOld =
      stock.find(
        (row) =>
          row.materialTypeId === existing.materialTypeId && row.micron === existing.micron,
      )?.stockKg ?? 0;

    const sameLine =
      existing.materialTypeId === data.materialTypeId && existing.micron === data.micron;

    const oldLineAfter = sameLine
      ? currentOld - existing.weightKg + weightKg
      : currentOld - existing.weightKg;

    if (oldLineAfter < -0.0005) {
      backToForm(
        data.id,
        sameLine
          ? "This receipt is partly used in production. Reduce the weight by less than the stock on hand."
          : "This receipt is partly used in production. Delete or adjust those production runs first.",
      );
    }

    await updateReceipt(data.id, input);
    revalidatePaths();
    redirectWith("/material-in", "ok", "Receipt updated. Stock and payment totals have been recalculated.");
  }

  await createReceipt(input);
  revalidatePaths();
  redirectWith("/material-in", "ok", "Receipt saved. Material stock and bill totals have been updated.");
}

export async function deleteReceiptAction(formData: FormData): Promise<void> {
  await requireUser();

  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    redirectWith("/material-in", "error", "That receipt could not be found.");
  }

  const receipt = await getReceiptById(id);
  if (!receipt) {
    redirectWith("/material-in", "error", "That receipt no longer exists.");
  }

  const stock = await getMaterialStock();
  const current =
    stock.find(
      (row) =>
        row.materialTypeId === receipt.materialTypeId && row.micron === receipt.micron,
    )?.stockKg ?? 0;

  if (current - receipt.weightKg < -0.0005) {
    redirectWith(
      "/material-in",
      "error",
      "This receipt is partly used in production. Delete or adjust those production runs first.",
    );
  }

  await deleteReceipt(id);
  revalidatePaths();
  redirectWith("/material-in", "ok", "Receipt deleted. Stock and payment totals have been recalculated.");
}

export async function addPaymentAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const returnTo = safeReturnTo(formData.get("returnTo"));

  const parsed = paymentSchema.safeParse({
    receiptId: formData.get("receiptId"),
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
  const receipt = await getReceiptById(data.receiptId);
  if (!receipt) {
    redirectWith(returnTo, "error", "That receipt no longer exists.");
  }
  if (receipt.totalAmount === null) {
    redirectWith(returnTo, "error", "Enter the bill amount before recording a payment.");
  }
  if (receipt.outstandingAmount <= 0.005) {
    redirectWith(returnTo, "error", "This bill is already fully paid.");
  }
  if (data.amount > receipt.outstandingAmount + 0.005) {
    redirectWith(
      returnTo,
      "error",
      `Payment is more than the amount still to pay (${formatINR(receipt.outstandingAmount)}).`,
    );
  }

  await createReceiptPayment({
    receiptId: data.receiptId,
    paymentDate: data.paymentDate,
    amount: data.amount,
    method: data.method,
    reference: data.reference && data.reference.length > 0 ? data.reference : null,
    notes: data.notes && data.notes.length > 0 ? data.notes : null,
    createdBy: user.id,
  });

  revalidatePaths();
  redirectWith(
    returnTo,
    "ok",
    `Payment of ${formatINR(data.amount)} recorded. The amount still to pay has been updated.`,
  );
}

export async function deletePaymentAction(formData: FormData): Promise<void> {
  await requireUser();

  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    redirectWith("/material-in", "error", "That payment could not be found.");
  }

  const receiptId = await deleteReceiptPayment(id);
  revalidatePaths();

  if (!receiptId) {
    redirectWith("/material-in", "error", "That payment no longer exists.");
  }

  redirectWith(
    `/material-in/${receiptId}/edit`,
    "ok",
    "Payment removed. The amount still to pay has been recalculated.",
  );
}

export async function markReminderAction(formData: FormData): Promise<void> {
  await requireUser();

  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    redirectWith("/material-in", "error", "That receipt could not be found.");
  }

  const receipt = await getReceiptById(id);
  if (!receipt) {
    redirectWith("/material-in", "error", "That receipt no longer exists.");
  }

  await markReceiptReminded(id, todayISO());
  revalidatePaths();
  redirectWith(
    "/material-in",
    "ok",
    `Reminder marked for bill ${receipt.billNo}. The next reminder follows your repeat schedule.`,
  );
}

export async function addMaterialTypeAction(formData: FormData): Promise<void> {
  await requireUser();

  const returnTo = safeReturnTo(formData.get("returnTo"));
  const parsed = typeSchema.safeParse({
    name: formData.get("name"),
    returnTo: formData.get("returnTo"),
  });

  if (!parsed.success) {
    redirectWith(returnTo, "error", parsed.error.issues[0]?.message ?? "Enter a type name.");
  }

  const name = parsed.data.name;
  const db = await getDb();

  const existing = await db.query<{ id: number; active: boolean }>(
    "select id, active from material_types where lower(name) = lower($1) limit 1",
    [name],
  );

  let id = existing[0]?.id;
  let message = `Material type "${name}" is ready.`;

  if (id) {
    if (!existing[0]?.active) {
      await db.query("update material_types set active = true where id = $1", [id]);
      message = `Material type "${name}" is active again.`;
    }
  } else {
    const inserted = await db.query<{ id: number }>(
      "insert into material_types (name) values ($1) returning id",
      [name],
    );
    id = inserted[0]?.id;
  }

  if (!id) {
    redirectWith(returnTo, "error", "The material type could not be saved.");
  }

  revalidatePaths();

  const separator = returnTo.includes("?") ? "&" : "?";
  redirect(`${returnTo}${separator}type=${id}&ok=${encodeURIComponent(message)}`);
}

export async function removeMaterialTypeAction(formData: FormData): Promise<void> {
  await requireUser();

  const returnTo = safeReturnTo(formData.get("returnTo"));
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    redirectWith(returnTo, "error", "That material type could not be found.");
  }

  const db = await getDb();
  const rows = await db.query<{
    id: number;
    name: string;
    receipt_count: number | string;
    production_count: number | string;
  }>(
    `select mt.id,
            mt.name,
            (select count(*)::int from material_receipts r
              where r.material_type_id = mt.id) as receipt_count,
            (select count(*)::int from production_runs p
              where p.material_type_id = mt.id) as production_count
       from material_types mt
      where mt.id = $1
      limit 1`,
    [id],
  );

  const type = rows[0];
  if (!type) {
    redirectWith(returnTo, "error", "That material type no longer exists.");
  }

  const used =
    Number(type.receipt_count) + Number(type.production_count) > 0;

  if (used) {
    await db.query("update material_types set active = false where id = $1", [id]);
    revalidatePaths();
    redirectWith(
      returnTo,
      "ok",
      `Material type "${type.name}" was archived. Old receipts keep their history, and you can restore it anytime.`,
    );
  }

  await db.query("delete from material_types where id = $1", [id]);
  revalidatePaths();
  redirectWith(
    returnTo,
    "ok",
    `Material type "${type.name}" was removed because no receipts or production runs use it.`,
  );
}

export async function restoreMaterialTypeAction(formData: FormData): Promise<void> {
  await requireUser();

  const returnTo = safeReturnTo(formData.get("returnTo"));
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    redirectWith(returnTo, "error", "That material type could not be found.");
  }

  const db = await getDb();
  const rows = await db.query<{ name: string }>(
    "update material_types set active = true where id = $1 returning name",
    [id],
  );

  const type = rows[0];
  if (!type) {
    redirectWith(returnTo, "error", "That material type no longer exists.");
  }

  revalidatePaths();
  redirectWith(returnTo, "ok", `Material type "${type.name}" is active again.`);
}

function revalidatePaths(): void {
  revalidatePath("/material-in");
  revalidatePath("/material-in/[id]", "page");
  revalidatePath("/inventory");
  revalidatePath("/dashboard");
  revalidatePath("/production");
}
