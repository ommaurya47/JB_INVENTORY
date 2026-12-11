import { getDb } from "@/lib/db";

/**
 * Database-backed login throttling.
 *
 * A fixed window per email: after `LOGIN_MAX_ATTEMPTS` failures inside
 * `LOGIN_WINDOW_MINUTES`, sign-in is refused until the window expires. Storing
 * this in Postgres means a restart (or a different serverless instance) cannot
 * reset the counter.
 */

export const LOGIN_WINDOW_MINUTES = 15;
export const LOGIN_MAX_ATTEMPTS = 8;

export type LoginLimit = {
  limited: boolean;
  retryAfterMinutes: number;
};

export async function checkLoginLimit(email: string): Promise<LoginLimit> {
  const db = await getDb();
  const rows = await db.query<{ count: number | string; retry_seconds: number | string }>(
    `select count,
            greatest(0, ceil(extract(epoch from (reset_at - now()))))::int as retry_seconds
       from login_attempts
      where email = $1
        and reset_at > now()
      limit 1`,
    [email],
  );

  const row = rows[0];
  if (!row) return { limited: false, retryAfterMinutes: 0 };

  const count = Number(row.count);
  if (!Number.isFinite(count) || count < LOGIN_MAX_ATTEMPTS) {
    return { limited: false, retryAfterMinutes: 0 };
  }

  const seconds = Number(row.retry_seconds);
  return {
    limited: true,
    retryAfterMinutes: Number.isFinite(seconds) ? Math.max(1, Math.ceil(seconds / 60)) : 1,
  };
}

/** Records one failed attempt, starting a fresh window when the old one expired. */
export async function registerLoginFailure(email: string): Promise<void> {
  const db = await getDb();

  await db.query(
    `insert into login_attempts (email, count, reset_at, updated_at)
     values ($1, 1, now() + ($2 || ' minutes')::interval, now())
     on conflict (email) do update
        set count = case
                      when login_attempts.reset_at <= now() then 1
                      else login_attempts.count + 1
                    end,
            reset_at = case
                         when login_attempts.reset_at <= now()
                           then now() + ($2 || ' minutes')::interval
                         else login_attempts.reset_at
                       end,
            updated_at = now()`,
    [email, LOGIN_WINDOW_MINUTES],
  );

  // Cheap opportunistic cleanup. Failure rows are tiny, but never let them grow
  // without bound.
  await db.query(
    "delete from login_attempts where reset_at < now() - interval '1 day'",
  );
}

/** Clears the counter after a successful sign-in. */
export async function clearLoginFailures(email: string): Promise<void> {
  const db = await getDb();
  await db.query("delete from login_attempts where email = $1", [email]);
}
