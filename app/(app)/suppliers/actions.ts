"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/guard";
import { getDb } from "@/lib/db";
import { isValidGstNo, normaliseGstNo } from "@/lib/gst";

const optionalEmail = z
  .string()
  .trim()
  .max(200, "Email is too long.")
  .optional()
  .refine((value) => !value || z.email().safeParse(value).success, {
    message: "Enter a valid email address.",
  });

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

const supplierSchema = z.object({
  id: z.preprocess(
    (value) => (value === "" || value === null || value === undefined ? undefined : value),
    z.coerce.number().int().positive().optional(),
  ),
  name: z.string().trim().min(1, "Enter the supplier name.").max(120, "That name is too long."),
  phone: z.string().trim().max(50, "Phone number is too long.").optional(),
  email: optionalEmail,
  gstNo: optionalGstNo,
  address: z.string().trim().max(500, "Address is too long.").optional(),
  notes: z.string().trim().max(1000, "Notes are too long.").optional(),
});

const emptyToNull = (value: string | undefined): string | null =>
  value && value.length > 0 ? value : null;

function redirectWith(path: string, kind: "ok" | "error", message: string): never {
  const separator = path.includes("?") ? "&" : "?";
  redirect(`${path}${separator}${kind}=${encodeURIComponent(message)}`);
}

export async function saveSupplierAction(formData: FormData): Promise<void> {
  await requireUser();

  const parsed = supplierSchema.safeParse({
    id: formData.get("id"),
    name: formData.get("name"),
    phone: formData.get("phone"),
    email: formData.get("email"),
    gstNo: formData.get("gstNo"),
    address: formData.get("address"),
    notes: formData.get("notes"),
  });

  if (!parsed.success) {
    const id = Number(formData.get("id")) || undefined;
    redirectWith(
      id ? `/suppliers?edit=${id}` : "/suppliers",
      "error",
      parsed.error.issues[0]?.message ?? "Check the form and try again.",
    );
  }

  const data = parsed.data;
  const db = await getDb();

  const duplicate = await db.query<{ id: number }>(
    "select id from suppliers where lower(name) = lower($1) and id <> $2 limit 1",
    [data.name, data.id ?? 0],
  );
  if (duplicate.length > 0) {
    redirectWith(
      data.id ? `/suppliers?edit=${data.id}` : "/suppliers",
      "error",
      "A supplier with that name already exists.",
    );
  }

  if (data.gstNo) {
    const gstUsed = await db.query<{ name: string }>(
      "select name from suppliers where upper(gst_no) = upper($1) and id <> $2 limit 1",
      [data.gstNo, data.id ?? 0],
    );
    if (gstUsed.length > 0) {
      redirectWith(
        data.id ? `/suppliers?edit=${data.id}` : "/suppliers",
        "error",
        `That GST number is already saved for ${gstUsed[0]?.name ?? "another supplier"}.`,
      );
    }
  }

  const values = [
    data.name,
    emptyToNull(data.phone),
    emptyToNull(data.email),
    data.gstNo ?? null,
    emptyToNull(data.address),
    emptyToNull(data.notes),
  ];

  if (data.id) {
    await db.query(
      `update suppliers
          set name = $1, phone = $2, email = $3, gst_no = $4, address = $5, notes = $6,
              updated_at = now()
        where id = $7`,
      [...values, data.id],
    );
    revalidateSupplierPaths();
    redirectWith("/suppliers", "ok", "Supplier updated.");
  }

  await db.query(
    `insert into suppliers (name, phone, email, gst_no, address, notes)
     values ($1, $2, $3, $4, $5, $6)`,
    values,
  );
  revalidateSupplierPaths();
  redirectWith("/suppliers", "ok", "Supplier added.");
}

export async function toggleSupplierAction(formData: FormData): Promise<void> {
  await requireUser();

  const id = Number(formData.get("id"));
  const active = formData.get("active") === "true";

  if (!Number.isInteger(id) || id <= 0) {
    redirectWith("/suppliers", "error", "That supplier could not be found.");
  }

  const db = await getDb();
  await db.query("update suppliers set active = $1, updated_at = now() where id = $2", [
    active,
    id,
  ]);

  revalidateSupplierPaths();
  redirectWith(
    "/suppliers",
    "ok",
    active ? "Supplier is active again." : "Supplier deactivated. Past receipts are kept.",
  );
}

function revalidateSupplierPaths(): void {
  revalidatePath("/suppliers");
  revalidatePath("/material-in");
}
