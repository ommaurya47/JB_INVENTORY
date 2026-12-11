"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getDummyHash, verifyPassword } from "@/lib/auth/password";
import {
  checkLoginLimit,
  clearLoginFailures,
  registerLoginFailure,
} from "@/lib/auth/rate-limit";
import { createSession, destroySession } from "@/lib/auth/session";
import { recordLogin } from "@/lib/services/users";

const loginSchema = z.object({
  email: z.email("Enter a valid email address.").max(200),
  password: z.string().min(1, "Enter your password.").max(200),
});

function loginRedirect(message: string): never {
  redirect(`/login?error=${encodeURIComponent(message)}`);
}

export async function loginAction(formData: FormData): Promise<void> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    loginRedirect(parsed.error.issues[0]?.message ?? "Enter your email and password.");
  }

  const email = parsed.data.email.trim().toLowerCase();
  const password = parsed.data.password;

  const limit = await checkLoginLimit(email);
  if (limit.limited) {
    loginRedirect(
      `Too many attempts. Try again in ${limit.retryAfterMinutes} minute${
        limit.retryAfterMinutes === 1 ? "" : "s"
      }.`,
    );
  }

  const db = await getDb();
  const rows = await db.query<{
    id: number;
    name: string;
    email: string;
    role: "admin" | "member";
    password_hash: string;
  }>(
    `select id, name, email, role, password_hash
       from users
      where lower(email) = $1 and active = true
      limit 1`,
    [email],
  );

  const user = rows[0];

  // Always run a hash comparison so response time does not reveal whether
  // the email exists.
  const storedHash = user?.password_hash ?? (await getDummyHash());
  const valid = await verifyPassword(password, storedHash);

  if (!user || !valid) {
    await registerLoginFailure(email);
    loginRedirect("Email or password is incorrect.");
  }

  await clearLoginFailures(email);
  await recordLogin(user.id);
  await createSession(user.id);
  redirect("/dashboard");
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}
