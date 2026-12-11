import assert from "node:assert/strict";
import test from "node:test";
import {
  adminSafetyError,
  createUserSchema,
  normaliseEmail,
  resetUserPasswordSchema,
  updateUserSchema,
} from "../lib/users";

test("emails are trimmed and lowercased", () => {
  assert.equal(normaliseEmail("  Asha@Example.COM "), "asha@example.com");
});

test("a valid new account passes validation", () => {
  const parsed = createUserSchema.safeParse({
    name: "  Asha  ",
    email: " Asha@Example.com ",
    role: "member",
    password: "familypass1",
    confirmPassword: "familypass1",
  });

  assert.equal(parsed.success, true);
  if (!parsed.success) return;

  assert.equal(parsed.data.name, "Asha");
  assert.equal(parsed.data.email, "Asha@Example.com");
  assert.equal(parsed.data.role, "member");
});

test("new account validation rejects bad input", () => {
  const base = {
    name: "Asha",
    email: "asha@example.com",
    role: "member",
    password: "familypass1",
    confirmPassword: "familypass1",
  };

  assert.equal(createUserSchema.safeParse({ ...base, name: "  " }).success, false);
  assert.equal(createUserSchema.safeParse({ ...base, email: "not-an-email" }).success, false);
  assert.equal(createUserSchema.safeParse({ ...base, role: "owner" }).success, false);
  assert.equal(createUserSchema.safeParse({ ...base, password: "short" }).success, false);
  assert.equal(
    createUserSchema.safeParse({ ...base, confirmPassword: "different1" }).success,
    false,
  );
});

test("updates parse the active checkbox", () => {
  const parsed = updateUserSchema.safeParse({
    id: "4",
    name: "Asha",
    email: "asha@example.com",
    role: "admin",
    active: true,
  });

  assert.equal(parsed.success, true);
  if (!parsed.success) return;

  assert.equal(parsed.data.id, 4);
  assert.equal(parsed.data.role, "admin");
  assert.equal(parsed.data.active, true);
});

test("password resets require two matching passwords", () => {
  assert.equal(
    resetUserPasswordSchema.safeParse({
      id: "4",
      password: "newpassword1",
      confirmPassword: "newpassword1",
    }).success,
    true,
  );

  assert.equal(
    resetUserPasswordSchema.safeParse({
      id: "4",
      password: "newpassword1",
      confirmPassword: "newpassword2",
    }).success,
    false,
  );
});

test("admin safety blocks self-deactivation and self role changes", () => {
  const base = {
    actorId: 1,
    targetId: 1,
    targetRole: "admin" as const,
    targetActive: true,
    nextRole: "admin" as const,
    nextActive: true,
    activeAdminCount: 2,
  };

  assert.match(adminSafetyError({ ...base, nextActive: false }) ?? "", /deactivate your own/);
  assert.match(adminSafetyError({ ...base, nextRole: "member" }) ?? "", /change your own role/);
  assert.equal(adminSafetyError(base), null);
});

test("admin safety keeps at least one active admin", () => {
  const base = {
    actorId: 1,
    targetId: 2,
    targetRole: "admin" as const,
    targetActive: true,
    nextRole: "member" as const,
    nextActive: true,
    activeAdminCount: 1,
  };

  assert.match(adminSafetyError(base) ?? "", /at least one active admin/);
  assert.match(
    adminSafetyError({ ...base, nextRole: "admin", nextActive: false }) ?? "",
    /at least one active admin/,
  );
  assert.equal(adminSafetyError({ ...base, activeAdminCount: 2 }), null);
});

test("admin safety allows deactivating a member", () => {
  assert.equal(
    adminSafetyError({
      actorId: 1,
      targetId: 2,
      targetRole: "member",
      targetActive: true,
      nextRole: "member",
      nextActive: false,
      activeAdminCount: 1,
    }),
    null,
  );
});
