"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/guard";
import {
  createProduct,
  getProductById,
  setProductActive,
  skuExists,
  updateProduct,
  type ProductInput,
} from "@/lib/services/product";

const optionalPositiveInt = z.preprocess(
  (value) => (value === "" || value === null || value === undefined ? undefined : value),
  z.coerce.number().int().positive().optional(),
);

const optionalPrice = z.preprocess(
  (value) => (value === "" || value === null || value === undefined ? undefined : value),
  z.coerce.number().nonnegative().max(10_000_000).optional(),
);

const productSchema = z.object({
  id: optionalPositiveInt,
  name: z.string().trim().min(1, "Enter the product name.").max(120, "That name is too long."),
  sku: z.string().trim().max(60, "SKU is too long.").optional(),
  category: z.string().trim().max(60, "Category is too long.").optional(),
  notes: z.string().trim().max(1000, "Notes are too long.").optional(),
  lowStockPcs: z.preprocess(
    (value) => (value === "" || value === null || value === undefined ? 0 : value),
    z.coerce.number().int().min(0, "Low stock must be zero or more.").max(1_000_000_000),
  ),
  active: z.boolean(),
});

const variantSchema = z.object({
  micron: z.coerce
    .number()
    .int("Micron must be a whole number.")
    .min(1, "Micron must be at least 1.")
    .max(10000, "Micron looks too high."),
  weightG: z.coerce
    .number()
    .positive("Piece weight must be greater than zero.")
    .max(1_000_000, "That piece weight is too large."),
  salePrice: optionalPrice,
  wholesalePrice: optionalPrice,
});

const emptyToNull = (value: string | undefined): string | null =>
  value && value.length > 0 ? value : null;

function redirectWith(path: string, kind: "ok" | "error", message: string): never {
  const separator = path.includes("?") ? "&" : "?";
  redirect(`${path}${separator}${kind}=${encodeURIComponent(message)}`);
}

function backToForm(id: number | undefined, message: string): never {
  redirectWith(id ? `/products/${id}/edit` : "/products/new", "error", message);
}

function textEntries(formData: FormData, key: string): string[] {
  return formData
    .getAll(key)
    .map((value) => (typeof value === "string" ? value : ""))
    .map((value) => value.trim());
}

export async function saveProductAction(formData: FormData): Promise<void> {
  await requireUser();

  const idValue = Number(formData.get("id"));
  const id = Number.isInteger(idValue) && idValue > 0 ? idValue : undefined;

  const parsed = productSchema.safeParse({
    id: formData.get("id"),
    name: formData.get("name") ?? "",
    sku: formData.get("sku") ?? "",
    category: formData.get("category") ?? "",
    notes: formData.get("notes") ?? "",
    lowStockPcs: formData.get("lowStockPcs") ?? 0,
    active: formData.get("active") === "true" || formData.get("active") === "on",
  });

  if (!parsed.success) {
    backToForm(id, parsed.error.issues[0]?.message ?? "Check the form and try again.");
  }

  const microns = textEntries(formData, "micron");
  const weights = textEntries(formData, "weightG");
  const salePrices = textEntries(formData, "salePrice");
  const wholesalePrices = textEntries(formData, "wholesalePrice");
  const rowCount = Math.max(microns.length, weights.length, salePrices.length, wholesalePrices.length);

  const variants: ProductInput["variants"] = [];
  const seenMicrons = new Set<number>();

  for (let index = 0; index < rowCount; index += 1) {
    const micron = microns[index] ?? "";
    const weightG = weights[index] ?? "";
    const salePrice = salePrices[index] ?? "";
    const wholesalePrice = wholesalePrices[index] ?? "";

    // Ignore entirely blank rows left behind by the browser.
    if (!micron && !weightG && !salePrice && !wholesalePrice) continue;

    const variant = variantSchema.safeParse({ micron, weightG, salePrice, wholesalePrice });
    if (!variant.success) {
      backToForm(
        id,
        `Row ${index + 1}: ${variant.error.issues[0]?.message ?? "check the values."}`,
      );
    }

    if (seenMicrons.has(variant.data.micron)) {
      backToForm(id, `Micron ${variant.data.micron} is listed twice. Each micron can appear once.`);
    }
    seenMicrons.add(variant.data.micron);

    variants.push({
      micron: variant.data.micron,
      weightG: Math.round(variant.data.weightG * 1000) / 1000,
      salePrice: variant.data.salePrice ?? null,
      wholesalePrice: variant.data.wholesalePrice ?? null,
    });
  }

  if (variants.length === 0) {
    backToForm(id, "Add at least one micron with its piece weight.");
  }

  variants.sort((a, b) => a.micron - b.micron);

  const sku = emptyToNull(parsed.data.sku);
  if (sku && (await skuExists(sku, id))) {
    backToForm(id, `SKU "${sku}" is already used by another product.`);
  }

  const input: ProductInput = {
    name: parsed.data.name,
    sku,
    category: emptyToNull(parsed.data.category),
    notes: emptyToNull(parsed.data.notes),
    lowStockPcs: parsed.data.lowStockPcs,
    active: parsed.data.active,
    variants,
  };

  if (id) {
    const existing = await getProductById(id);
    if (!existing) {
      redirectWith("/products", "error", "That product no longer exists.");
    }

    await updateProduct(id, input);
    revalidateProductPaths();
    redirectWith("/products", "ok", "Product updated. Every micron price is current.");
  }

  await createProduct(input);
  revalidateProductPaths();
  redirectWith("/products", "ok", "Product added. You can record production for it now.");
}

export async function toggleProductAction(formData: FormData): Promise<void> {
  await requireUser();

  const id = Number(formData.get("id"));
  const active = formData.get("active") === "true";

  if (!Number.isInteger(id) || id <= 0) {
    redirectWith("/products", "error", "That product could not be found.");
  }

  await setProductActive(id, active);
  revalidateProductPaths();
  redirectWith(
    "/products",
    "ok",
    active
      ? "Product restored and available again."
      : "Product archived. Past records are kept and you can restore it any time.",
  );
}

function revalidateProductPaths(): void {
  revalidatePath("/products");
  revalidatePath("/inventory");
  revalidatePath("/dashboard");
}
