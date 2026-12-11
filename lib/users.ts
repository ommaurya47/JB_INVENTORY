import { z } from "zod";

/** Pure account rules shared by the server actions, the UI and the tests. */

export const USER_ROLES = ["admin", "member"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export function normaliseEmail(value: string): string {
  return value.trim().toLowerCase();
}

const emailSchema = z
  .string()
  .trim()
  .max(200, "That email is too long.")
  .refine((value) => z.email().safeParse(value).success, "Enter a valid email address.");

const nameSchema = z
  .string()
  .trim()
  .min(1, "Enter the person's name.")
  .max(80, "That name is too long.");

const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters for the password.")
  .max(200, "That password is too long.");

export const createUserSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    role: z.enum(USER_ROLES, "Choose admin or member."),
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Repeat the password."),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "The passwords do not match.",
    path: ["confirmPassword"],
  });

export const updateUserSchema = z.object({
  id: z.coerce.number().int().positive("That account could not be found."),
  name: nameSchema,
  email: emailSchema,
  role: z.enum(USER_ROLES, "Choose admin or member."),
  active: z.boolean(),
});

export const resetUserPasswordSchema = z
  .object({
    id: z.coerce.number().int().positive("That account could not be found."),
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Repeat the password."),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "The passwords do not match.",
    path: ["confirmPassword"],
  });

export type AdminSafetyInput = {
  actorId: number;
  targetId: number;
  targetRole: UserRole;
  targetActive: boolean;
  nextRole: UserRole;
  nextActive: boolean;
  activeAdminCount: number;
};

/**
 * Returns an error message when an account change would lock someone out or
 * leave the app without an active admin.
 */
export function adminSafetyError({
  actorId,
  targetId,
  targetRole,
  targetActive,
  nextRole,
  nextActive,
  activeAdminCount,
}: AdminSafetyInput): string | null {
  if (targetId === actorId) {
    if (!nextActive) return "You cannot deactivate your own account.";
    if (nextRole !== targetRole) return "You cannot change your own role.";
  }

  const wasActiveAdmin = targetRole === "admin" && targetActive;
  const staysActiveAdmin = nextRole === "admin" && nextActive;

  if (wasActiveAdmin && !staysActiveAdmin && activeAdminCount <= 1) {
    return "Keep at least one active admin account.";
  }

  return null;
}
