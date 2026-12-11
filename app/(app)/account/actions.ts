"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/guard";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSession, destroyAllSessions } from "@/lib/auth/session";
import { getDb } from "@/lib/db";

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: z
      .string()
      .min(8, "Use at least 8 characters for the new password.")
      .max(200, "That password is too long."),
    confirmPassword: z.string().min(1, "Repeat the new password."),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: "The new passwords do not match.",
    path: ["confirmPassword"],
  });

function fail(message: string): never {
  redirect(`/account?error=${encodeURIComponent(message)}`);
}

export async function changePasswordAction(formData: FormData): Promise<void> {
  const user = await requireUser();

  const parsed = passwordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    fail(parsed.error.issues[0]?.message ?? "Check the form and try again.");
  }

  const { currentPassword, newPassword } = parsed.data;
  const db = await getDb();

  const rows = await db.query<{ password_hash: string }>(
    "select password_hash from users where id = $1 limit 1",
    [user.id],
  );

  const storedHash = rows[0]?.password_hash;
  if (!storedHash || !(await verifyPassword(currentPassword, storedHash))) {
    fail("Your current password is incorrect.");
  }

  const newHash = await hashPassword(newPassword);
  await db.query("update users set password_hash = $1, updated_at = now() where id = $2", [
    newHash,
    user.id,
  ]);

  // Sign out any other devices, then keep this one signed in.
  await destroyAllSessions(user.id);
  await createSession(user.id);

  redirect("/account?ok=1");
}
