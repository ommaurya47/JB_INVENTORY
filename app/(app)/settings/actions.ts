"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/guard";
import { settingsSchema } from "@/lib/settings";
import { resetWorkspaceData } from "@/lib/services/maintenance";
import { updateSettings } from "@/lib/services/settings";

function redirectWith(kind: "ok" | "error", message: string): never {
  redirect(`/settings?${kind}=${encodeURIComponent(message)}`);
}

export async function saveSettingsAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const parsed = settingsSchema.safeParse({
    companyName: formData.get("companyName"),
    companyAddress: formData.get("companyAddress"),
    companyLogoUrl: formData.get("companyLogoUrl"),
    defaultWastagePct: formData.get("defaultWastagePct"),
  });

  if (!parsed.success) {
    redirectWith("error", parsed.error.issues[0]?.message ?? "Check the settings and try again.");
  }

  await updateSettings(parsed.data);

  revalidatePath("/settings");
  revalidatePath("/", "layout");
  revalidatePath("/production");
  redirectWith("ok", "Settings saved.");
}

/** Permanently removes all business records so testing can start from zero. */
export async function resetDataAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const confirmation = String(formData.get("confirm") ?? "")
    .trim()
    .toUpperCase();

  if (confirmation !== "RESET") {
    redirectWith("error", "Type RESET exactly to delete all data.");
  }

  const result = await resetWorkspaceData();

  revalidatePath("/", "layout");
  redirectWith(
    "ok",
    `All test data deleted: ${result.deletedProducts} products, ${result.deletedReceipts} receipts, ` +
      `${result.deletedProductions} production runs and ${result.deletedDispatches} dispatches removed.`,
  );
}
