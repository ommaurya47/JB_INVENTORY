"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/guard";
import { calculateProductionOutcome } from "@/lib/production-calc";
import { formatNumber } from "@/lib/format";
import { getProductById, getFinishedPiecesFor } from "@/lib/services/product";
import {
  createProduction,
  deleteProduction,
  getAvailableMaterialKg,
  getDefaultWastagePct,
  getProductionById,
  updateProduction,
  type ProductionInput,
} from "@/lib/services/production";

const optionalPositiveInt = z.preprocess(
  (value) => (value === "" || value === null || value === undefined ? undefined : value),
  z.coerce.number().int().positive().optional(),
);

const productionSchema = z.object({
  id: optionalPositiveInt,
  productionDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid production date.")
    .refine((value) => !Number.isNaN(Date.parse(value)), "Choose a valid production date."),
  productId: z.coerce.number().int().positive("Choose a product."),
  micron: z.coerce
    .number()
    .int("Micron must be a whole number.")
    .min(1, "Micron must be at least 1.")
    .max(10000, "Micron looks too high."),
  materialTypeId: z.coerce.number().int().positive("Choose the material used."),
  materialMicron: z.coerce
    .number()
    .int("Material micron must be a whole number.")
    .min(1, "Material micron must be at least 1.")
    .max(10000, "Material micron looks too high."),
  weight: z.coerce
    .number()
    .positive("Enter the material weight used.")
    .max(5_000_000, "That weight is too large."),
  unit: z.enum(["kg", "ton"], "Choose kg or ton."),
  wastagePct: z.preprocess(
    (value) => (value === "" || value === null || value === undefined ? undefined : value),
    z.coerce
      .number()
      .min(0, "Wastage cannot be negative.")
      .max(99.99, "Wastage must be below 100%.")
      .optional(),
  ),
  shotWeightG: z.preprocess(
    (value) => (value === "" || value === null || value === undefined ? undefined : value),
    z.coerce
      .number()
      .positive("Sheet / shot weight must be more than 0 g.")
      .max(1_000_000, "That sheet / shot weight is too large.")
      .optional(),
  ),
  cavities: z.preprocess(
    (value) => (value === "" || value === null || value === undefined ? undefined : value),
    z.coerce
      .number()
      .int("Cavities must be a whole number.")
      .min(1, "Cavities must be at least 1.")
      .max(10_000, "That cavity count is too large.")
      .optional(),
  ),
  actualPieces: z.preprocess(
    (value) => (value === "" || value === null || value === undefined ? undefined : value),
    z.coerce
      .number()
      .int("Actual pieces must be a whole number.")
      .min(1, "Actual pieces must be at least 1.")
      .max(1_000_000_000, "That piece count is too large.")
      .optional(),
  ),
  notes: z.string().trim().max(1000, "Notes are too long.").optional(),
});

const round2 = (value: number) => Math.round(value * 100) / 100;
const round3 = (value: number) => Math.round(value * 1000) / 1000;

function redirectWith(path: string, kind: "ok" | "error", message: string): never {
  const separator = path.includes("?") ? "&" : "?";
  redirect(`${path}${separator}${kind}=${encodeURIComponent(message)}`);
}

function backToForm(id: number | undefined, message: string): never {
  redirectWith(id ? `/production/${id}/edit` : "/production/new", "error", message);
}

export async function saveProductionAction(formData: FormData): Promise<void> {
  const user = await requireUser();

  const idValue = Number(formData.get("id"));
  const id = Number.isInteger(idValue) && idValue > 0 ? idValue : undefined;

  const parsed = productionSchema.safeParse({
    id: formData.get("id"),
    productionDate: formData.get("productionDate"),
    productId: formData.get("productId"),
    micron: formData.get("micron"),
    materialTypeId: formData.get("materialTypeId"),
    materialMicron: formData.get("materialMicron"),
    weight: formData.get("weight"),
    unit: formData.get("unit"),
    wastagePct: formData.get("wastagePct"),
    shotWeightG: formData.get("shotWeightG"),
    cavities: formData.get("cavities"),
    actualPieces: formData.get("actualPieces"),
    notes: formData.get("notes") ?? "",
  });

  if (!parsed.success) {
    backToForm(id, parsed.error.issues[0]?.message ?? "Check the form and try again.");
  }

  const data = parsed.data;

  const product = await getProductById(data.productId);
  if (!product) {
    backToForm(id, "That product no longer exists.");
  }

  if (!id && !product.active) {
    backToForm(id, "That product is archived. Restore it before recording production.");
  }

  const variant = product.variants.find((item) => item.micron === data.micron);
  if (!variant) {
    backToForm(id, `${product.name} does not have a ${data.micron} micron size.`);
  }

  const weightKg = round3(data.unit === "ton" ? data.weight * 1000 : data.weight);
  const shotWeightG = data.shotWeightG ?? null;
  const cavities = data.cavities ?? null;
  // Shot mode mirrors the Material plan calculator, which defaults to no extra
  // rejects. Legacy piece-weight runs keep the Settings default.
  const wastagePct = round2(
    data.wastagePct ?? (shotWeightG !== null ? 0 : await getDefaultWastagePct()),
  );

  const available = await getAvailableMaterialKg(
    data.materialTypeId,
    data.materialMicron,
    id,
  );

  if (available + 0.0005 < weightKg) {
    backToForm(
      id,
      available > 0
        ? `Only ${formatNumber(available)} kg of that material and micron is available.`
        : "That material and micron has no stock left. Record a receipt first.",
    );
  }

  const outcome = calculateProductionOutcome({
    materialKg: weightKg,
    pieceWeightG: variant.weightG,
    wastagePct,
    shotWeightG,
    cavities,
  });

  if (outcome.incompleteShotInputs) {
    backToForm(
      id,
      "Enter both the sheet / shot weight and cavities, or leave both blank.",
    );
  }

  if (outcome.finishedExceedsShot) {
    backToForm(
      id,
      `Finished pieces weigh ${formatNumber((cavities ?? 0) * variant.weightG)} g per shot, more than the ${formatNumber(shotWeightG ?? 0)} g sheet. Check the cavities or the piece weight.`,
    );
  }

  if (shotWeightG !== null && !outcome.valid) {
    backToForm(
      id,
      `The material entered is less than one ${formatNumber(shotWeightG)} g shot. Increase the weight or check the sheet / shot weight.`,
    );
  }

  const actualPieces = data.actualPieces ?? outcome.calculatedPieces;
  if (actualPieces <= 0) {
    backToForm(
      id,
      shotWeightG !== null
        ? "This run produces 0 pieces. Increase the material weight or reduce the extra rejects."
        : "This weight produces 0 pieces. Increase the material weight, lower wastage, or enter the actual pieces.",
    );
  }

  const existing = id ? await getProductionById(id) : null;
  if (id && !existing) {
    redirectWith("/production", "error", "That production run no longer exists.");
  }

  // Reducing or moving a run may not leave dispatched pieces without production.
  if (id && existing) {
    const sameLine =
      existing.productId === product.id && existing.micron === variant.micron;
    const oldLineAvailable = await getFinishedPiecesFor(
      existing.productId,
      existing.micron,
      { excludeProductionId: id },
    );
    const oldLineAfter = sameLine
      ? oldLineAvailable + actualPieces
      : oldLineAvailable;

    if (oldLineAfter < 0) {
      backToForm(
        id,
        `That change would leave ${formatNumber(Math.ceil(-oldLineAfter))} dispatched pieces without production. Delete or adjust those dispatches first.`,
      );
    }
  }

  const input: ProductionInput = {
    productionDate: data.productionDate,
    productId: product.id,
    productName: product.name,
    micron: variant.micron,
    pieceWeightG: variant.weightG,
    materialTypeId: data.materialTypeId,
    materialMicron: data.materialMicron,
    materialWeightKg: weightKg,
    enteredUnit: data.unit,
    enteredWeight: round3(data.weight),
    wastagePct,
    shotWeightG,
    cavities,
    calculatedWastageKg: round3(outcome.calculatedWastageKg),
    leftoverMaterialKg: round3(outcome.leftoverMaterialKg),
    calculatedPieces: outcome.calculatedPieces,
    actualPieces,
    notes: data.notes && data.notes.length > 0 ? data.notes : null,
    createdBy: user.id,
  };

  if (id) {
    await updateProduction(id, input);
    revalidateProductionPaths();
    redirectWith("/production", "ok", "Production updated. Stock has been recalculated.");
  }

  await createProduction(input);
  revalidateProductionPaths();
  redirectWith(
    "/production",
    "ok",
    `Production saved. ${formatNumber(actualPieces)} pieces added to finished stock.`,
  );
}

export async function deleteProductionAction(formData: FormData): Promise<void> {
  await requireUser();

  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    redirectWith("/production", "error", "That production run could not be found.");
  }

  const existing = await getProductionById(id);
  if (!existing) {
    redirectWith("/production", "error", "That production run no longer exists.");
  }

  const balance = await getFinishedPiecesFor(existing.productId, existing.micron, {
    excludeProductionId: id,
  });
  if (balance < 0) {
    redirectWith(
      "/production",
      "error",
      `Cannot delete this run: ${formatNumber(Math.ceil(-balance))} of its pieces have already been dispatched. Delete or adjust those dispatches first.`,
    );
  }

  await deleteProduction(id);
  revalidateProductionPaths();
  redirectWith(
    "/production",
    "ok",
    "Production deleted. Material returned to stock and finished pieces were reduced.",
  );
}

function revalidateProductionPaths(): void {
  revalidatePath("/production");
  revalidatePath("/inventory");
  revalidatePath("/dashboard");
  revalidatePath("/products");
  revalidatePath("/material-in");
  revalidatePath("/dispatch");
}
