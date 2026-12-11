"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/guard";
import { hashPassword } from "@/lib/auth/password";
import { destroyAllSessions } from "@/lib/auth/session";
import {
  adminSafetyError,
  createUserSchema,
  normaliseEmail,
  resetUserPasswordSchema,
  updateUserSchema,
} from "@/lib/users";
import {
  countActiveAdmins,
  createManagedUser,
  deleteManagedUser,
  getUserActivity,
  getUserByEmail,
  getUserById,
  setManagedUserPassword,
  updateManagedUser,
} from "@/lib/services/users";

function redirectWith(path: string, kind: "ok" | "error", message: string): never {
  const separator = path.includes("?") ? "&" : "?";
  redirect(`${path}${separator}${kind}=${encodeURIComponent(message)}`);
}

function firstIssue(issues: { message: string }[] | undefined): string {
  return issues?.[0]?.message ?? "Check the form and try again.";
}

export async function createUserAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const parsed = createUserSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    role: formData.get("role"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    redirectWith("/users", "error", firstIssue(parsed.error.issues));
  }

  const email = normaliseEmail(parsed.data.email);
  if (await getUserByEmail(email)) {
    redirectWith("/users", "error", "An account with that email already exists.");
  }

  const passwordHash = await hashPassword(parsed.data.password);
  await createManagedUser({
    name: parsed.data.name,
    email,
    passwordHash,
    role: parsed.data.role,
  });

  revalidatePath("/users");
  redirectWith("/users", "ok", `${parsed.data.name} can now sign in.`);
}

export async function updateUserAction(formData: FormData): Promise<void> {
  const actor = await requireAdmin();

  const parsed = updateUserSchema.safeParse({
    id: formData.get("id"),
    name: formData.get("name"),
    email: formData.get("email"),
    role: formData.get("role"),
    active: formData.get("active") === "on" || formData.get("active") === "true",
  });

  if (!parsed.success) {
    const id = Number(formData.get("id"));
    redirectWith(
      id > 0 ? `/users/${id}` : "/users",
      "error",
      firstIssue(parsed.error.issues),
    );
  }

  const target = await getUserById(parsed.data.id);
  if (!target) {
    redirectWith("/users", "error", "That account could not be found.");
  }

  const safety = adminSafetyError({
    actorId: actor.id,
    targetId: target.id,
    targetRole: target.role,
    targetActive: target.active,
    nextRole: parsed.data.role,
    nextActive: parsed.data.active,
    activeAdminCount: await countActiveAdmins(),
  });

  if (safety) {
    redirectWith(`/users/${target.id}`, "error", safety);
  }

  const email = normaliseEmail(parsed.data.email);
  const existing = await getUserByEmail(email);
  if (existing && existing.id !== target.id) {
    redirectWith(`/users/${target.id}`, "error", "Another account already uses that email.");
  }

  await updateManagedUser({
    id: target.id,
    name: parsed.data.name,
    email,
    role: parsed.data.role,
    active: parsed.data.active,
  });

  if (target.active && !parsed.data.active) {
    await destroyAllSessions(target.id);
  }

  revalidatePath("/users");
  revalidatePath(`/users/${target.id}`);
  revalidatePath("/", "layout");
  redirectWith(
    "/users",
    "ok",
    parsed.data.active ? `${parsed.data.name} was updated.` : `${parsed.data.name} was deactivated and signed out.`,
  );
}

export async function resetUserPasswordAction(formData: FormData): Promise<void> {
  const actor = await requireAdmin();

  const parsed = resetUserPasswordSchema.safeParse({
    id: formData.get("id"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    const id = Number(formData.get("id"));
    redirectWith(
      id > 0 ? `/users/${id}` : "/users",
      "error",
      firstIssue(parsed.error.issues),
    );
  }

  if (parsed.data.id === actor.id) {
    redirectWith(
      `/users/${actor.id}`,
      "error",
      "Use Account → Change password to change your own password.",
    );
  }

  const target = await getUserById(parsed.data.id);
  if (!target) {
    redirectWith("/users", "error", "That account could not be found.");
  }

  const passwordHash = await hashPassword(parsed.data.password);
  await setManagedUserPassword(target.id, passwordHash);
  await destroyAllSessions(target.id);

  revalidatePath(`/users/${target.id}`);
  redirectWith(
    `/users/${target.id}`,
    "ok",
    `Password reset for ${target.name}. They must sign in again.`,
  );
}

export async function deleteUserAction(formData: FormData): Promise<void> {
  const actor = await requireAdmin();
  const id = Number(formData.get("id"));

  if (!Number.isInteger(id) || id <= 0) {
    redirectWith("/users", "error", "That account could not be found.");
  }

  if (id === actor.id) {
    redirectWith("/users", "error", "You cannot delete your own account.");
  }

  const target = await getUserById(id);
  if (!target) {
    redirectWith("/users", "error", "That account could not be found.");
  }

  if (target.role === "admin" && target.active && (await countActiveAdmins()) <= 1) {
    redirectWith(`/users/${id}`, "error", "Keep at least one active admin account.");
  }

  const activity = await getUserActivity(id);
  if (activity.total > 0) {
    redirectWith(
      `/users/${id}`,
      "error",
      `This account has ${activity.total} saved records. Deactivate it instead to keep the history.`,
    );
  }

  await deleteManagedUser(id);
  revalidatePath("/users");
  redirectWith("/users", "ok", `${target.name} was deleted.`);
}
