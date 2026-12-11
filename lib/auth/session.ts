import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import { getDb } from "@/lib/db";

export const SESSION_COOKIE = "jb_session";
const SESSION_DAYS = 30;
const SESSION_MAX_AGE = SESSION_DAYS * 24 * 60 * 60;

export type UserRole = "admin" | "member";

export type SessionUser = {
  id: number;
  name: string;
  email: string;
  role: UserRole;
};

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Creates a database-backed session and sets the httpOnly cookie. */
export async function createSession(userId: number): Promise<void> {
  const db = await getDb();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE * 1000);

  // Opportunistic cleanup, keeps the table small without a cron job.
  await db.query("delete from sessions where expires_at < now()");

  await db.query(
    `insert into sessions (user_id, token_hash, expires_at)
     values ($1, $2, $3)`,
    [userId, hashToken(token), expiresAt.toISOString()],
  );

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

/** Removes the current session from the database and clears the cookie. */
export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;

  if (token) {
    const db = await getDb();
    await db.query("delete from sessions where token_hash = $1", [hashToken(token)]);
  }

  store.delete(SESSION_COOKIE);
}

/** Removes every session for a user (used after a password change). */
export async function destroyAllSessions(userId: number): Promise<void> {
  const db = await getDb();
  await db.query("delete from sessions where user_id = $1", [userId]);
}

/**
 * Reads the session cookie and returns the signed-in user, or null.
 * Cached per request so multiple calls in one render only hit the DB once.
 */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const db = await getDb();
  const rows = await db.query<SessionUser>(
    `select u.id, u.name, u.email, u.role
       from sessions s
       join users u on u.id = s.user_id
      where s.token_hash = $1
        and s.expires_at > now()
        and u.active = true
      limit 1`,
    [hashToken(token)],
  );

  return rows[0] ?? null;
});
