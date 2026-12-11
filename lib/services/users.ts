import { getDb } from "@/lib/db";
import type { UserRole } from "@/lib/auth/session";

export type ManagedUser = {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  createdAt: string | Date;
  lastLoginAt: string | Date | null;
  activeSessions: number;
};

export type UserSummary = {
  total: number;
  active: number;
  admins: number;
  members: number;
};

export type UserActivity = {
  receipts: number;
  productions: number;
  dispatches: number;
  total: number;
};

export type NewUserInput = {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
};

export type UserUpdateInput = {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
};

function num(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function listUsers(): Promise<ManagedUser[]> {
  const db = await getDb();
  const rows = await db.query<{
    id: number;
    name: string;
    email: string;
    role: UserRole;
    active: boolean;
    created_at: string | Date;
    last_login_at: string | Date | null;
    active_sessions: number | string;
  }>(
    `select u.id,
            u.name,
            u.email,
            u.role,
            u.active,
            u.created_at,
            u.last_login_at,
            (select count(*)::int
               from sessions s
              where s.user_id = u.id
                and s.expires_at > now()) as active_sessions
       from users u
      order by case when u.role = 'admin' then 0 else 1 end,
               u.active desc,
               lower(u.name) asc`,
  );

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    active: row.active,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
    activeSessions: num(row.active_sessions),
  }));
}

export async function getUserById(id: number): Promise<ManagedUser | null> {
  const users = await listUsers();
  return users.find((user) => user.id === id) ?? null;
}

export async function getUserByEmail(email: string): Promise<ManagedUser | null> {
  const db = await getDb();
  const rows = await db.query<{ id: number }>(
    "select id from users where lower(email) = lower($1) limit 1",
    [email],
  );

  const id = rows[0]?.id;
  return id ? getUserById(id) : null;
}

export async function getUserSummary(): Promise<UserSummary> {
  const db = await getDb();
  const rows = await db.query<{
    total: number | string;
    active: number | string;
    admins: number | string;
    members: number | string;
  }>(
    `select count(*)::int as total,
            count(*) filter (where active)::int as active,
            count(*) filter (where role = 'admin')::int as admins,
            count(*) filter (where role = 'member')::int as members
       from users`,
  );

  const row = rows[0];
  return {
    total: num(row?.total),
    active: num(row?.active),
    admins: num(row?.admins),
    members: num(row?.members),
  };
}

/** Active admins are the accounts that can still manage users and settings. */
export async function countActiveAdmins(): Promise<number> {
  const db = await getDb();
  const rows = await db.query<{ count: number | string }>(
    "select count(*)::int as count from users where role = 'admin' and active = true",
  );
  return num(rows[0]?.count);
}

/** Counts records owned by a user, used before allowing a permanent delete. */
export async function getUserActivity(id: number): Promise<UserActivity> {
  const db = await getDb();
  const rows = await db.query<{
    receipts: number | string;
    productions: number | string;
    dispatches: number | string;
  }>(
    `select (select count(*)::int from material_receipts where created_by = $1) as receipts,
            (select count(*)::int from production_runs where created_by = $1) as productions,
            (select count(*)::int from dispatches where created_by = $1) as dispatches`,
    [id],
  );

  const row = rows[0];
  const receipts = num(row?.receipts);
  const productions = num(row?.productions);
  const dispatches = num(row?.dispatches);

  return {
    receipts,
    productions,
    dispatches,
    total: receipts + productions + dispatches,
  };
}

export async function createManagedUser(input: NewUserInput): Promise<number> {
  const db = await getDb();
  const rows = await db.query<{ id: number }>(
    `insert into users (name, email, password_hash, role)
     values ($1, $2, $3, $4)
     returning id`,
    [input.name, input.email, input.passwordHash, input.role],
  );

  return rows[0].id;
}

export async function updateManagedUser(input: UserUpdateInput): Promise<void> {
  const db = await getDb();
  await db.query(
    `update users
        set name = $1, email = $2, role = $3, active = $4, updated_at = now()
      where id = $5`,
    [input.name, input.email, input.role, input.active, input.id],
  );
}

export async function setManagedUserPassword(id: number, passwordHash: string): Promise<void> {
  const db = await getDb();
  await db.query(
    "update users set password_hash = $1, updated_at = now() where id = $2",
    [passwordHash, id],
  );
}

/**
 * Removes an account permanently. Callers must check activity first; sessions
 * cascade and receipt/production/dispatch links become null.
 */
export async function deleteManagedUser(id: number): Promise<void> {
  const db = await getDb();
  await db.query("delete from users where id = $1", [id]);
}

/** Updates the last sign-in stamp after a successful login. */
export async function recordLogin(id: number): Promise<void> {
  const db = await getDb();
  await db.query("update users set last_login_at = now() where id = $1", [id]);
}
