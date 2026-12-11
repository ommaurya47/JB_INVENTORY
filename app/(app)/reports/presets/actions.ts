"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/guard";
import {
  normaliseDateRange,
  parseStoredReportFilters,
} from "@/lib/reports";
import {
  deleteReportPreset,
  getReportPresetById,
  getReportPresetByName,
  saveReportPreset,
} from "@/lib/services/report-presets";

const presetNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name for this preset.")
  .max(60, "Keep the preset name under 60 characters.");

function safeReportPath(value: FormDataEntryValue | null): string {
  const text = typeof value === "string" ? value : "";
  return text.startsWith("/reports?") || text.startsWith("/reports/print?")
    ? text
    : "/reports";
}

function redirectWithMessage(target: string, message: string): never {
  const separator = target.includes("?") ? "&" : "?";
  redirect(`${target}${separator}preset=${encodeURIComponent(message)}`);
}

export async function savePresetAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const target = safeReportPath(formData.get("returnTo"));

  const parsedName = presetNameSchema.safeParse(formData.get("name"));
  if (!parsedName.success) {
    redirectWithMessage(
      target,
      parsedName.error.issues[0]?.message ?? "Check the preset name and try again.",
    );
  }

  const range = normaliseDateRange(
    typeof formData.get("from") === "string" ? String(formData.get("from")) : null,
    typeof formData.get("to") === "string" ? String(formData.get("to")) : null,
  );
  const filters = parseStoredReportFilters(
    typeof formData.get("filters") === "string" ? String(formData.get("filters")) : null,
  );

  const existing = await getReportPresetByName(parsedName.data);
  if (existing && user.role !== "admin" && existing.createdBy !== user.id) {
    redirectWithMessage(
      target,
      "Only an admin or the preset creator can overwrite a shared preset.",
    );
  }

  await saveReportPreset(
    { name: parsedName.data, range, filters },
    user.id,
  );

  revalidatePath("/reports");
  redirectWithMessage(target, `Saved preset "${parsedName.data}".`);
}

export async function deletePresetAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const target = safeReportPath(formData.get("returnTo"));
  const id = Number(formData.get("id"));

  if (!Number.isSafeInteger(id) || id <= 0) {
    redirectWithMessage(target, "That preset could not be found.");
  }

  const preset = await getReportPresetById(id);
  if (!preset) {
    redirectWithMessage(target, "That preset could not be found.");
  }

  if (user.role !== "admin" && preset.createdBy !== user.id) {
    redirectWithMessage(target, "Only an admin or the preset creator can delete this preset.");
  }

  await deleteReportPreset(id);
  revalidatePath("/reports");
  redirectWithMessage(target, "Preset deleted.");
}
