import fs from "node:fs";
import path from "node:path";

/**
 * Small abstraction over the database driver.
 *
 * Local development uses PGlite (a real Postgres compiled to WASM) so there is
 * nothing to install. Production uses a hosted Postgres (Neon) through `pg`.
 * Both speak the same SQL dialect, so queries never need to change.
 */

export type Row = Record<string, unknown>;

export interface Queryable {
  query<T = Row>(sql: string, params?: readonly unknown[]): Promise<T[]>;
  exec(sql: string): Promise<void>;
}

export interface Database extends Queryable {
  readonly kind: "pglite" | "postgres";
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** Wraps a PGlite transaction so callers only see the small Queryable API. */
function txFromPglite(tx: {
  query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  exec(sql: string): Promise<unknown>;
}): Queryable {
  return {
    query: async <T>(sql: string, params: readonly unknown[] = []) => {
      const result = await tx.query<T>(sql, params as unknown[]);
      return result.rows as T[];
    },
    exec: async (sql: string) => {
      await tx.exec(sql);
    },
  };
}

async function createPglite(): Promise<Database> {
  const dir =
    process.env.PGLITE_DIR?.trim() || path.join(process.cwd(), ".data", "pg");

  fs.mkdirSync(dir, { recursive: true });

  const { PGlite } = await import("@electric-sql/pglite");
  const instance = new PGlite(dir);
  await instance.waitReady;

  return {
    kind: "pglite",
    query: async <T>(sql: string, params: readonly unknown[] = []) => {
      const result = await instance.query<T>(sql, params as unknown[]);
      return result.rows as T[];
    },
    exec: async (sql: string) => {
      await instance.exec(sql);
    },
    transaction: <T>(fn: (tx: Queryable) => Promise<T>) =>
      instance.transaction(async (tx) => fn(txFromPglite(tx as never))),
    close: async () => {
      await instance.close();
    },
  };
}

async function createPostgres(connectionString: string): Promise<Database> {
  const { Pool } = await import("pg");

  const isLocal = /(?:^|@)(localhost|127\.0\.0\.1)(?::|\/)/.test(connectionString);
  const pool = new Pool({
    connectionString,
    max: 3,
    ssl: isLocal ? undefined : { rejectUnauthorized: false },
  });

  return {
    kind: "postgres",
    query: async <T>(sql: string, params: readonly unknown[] = []) => {
      const result = await pool.query(sql, params as unknown[]);
      return result.rows as T[];
    },
    exec: async (sql: string) => {
      await pool.query(sql);
    },
    transaction: async <T>(fn: (tx: Queryable) => Promise<T>) => {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const result = await fn({
          query: async <R>(sql: string, params: readonly unknown[] = []) => {
            const res = await client.query(sql, params as unknown[]);
            return res.rows as R[];
          },
          exec: async (sql: string) => {
            await client.query(sql);
          },
        });
        await client.query("commit");
        return result;
      } catch (error) {
        await client.query("rollback");
        throw error;
      } finally {
        client.release();
      }
    },
    close: async () => {
      await pool.end();
    },
  };
}

const globalForDb = globalThis as typeof globalThis & {
  __jbDb?: Promise<Database>;
};

/**
 * Opens a new connection. Scripts pass `{ autoMigrate: false }` so they can
 * report exactly which migrations they applied.
 */
export async function connectDb(
  options: { autoMigrate?: boolean } = {},
): Promise<Database> {
  const url = process.env.DATABASE_URL?.trim();

  if (!url && process.env.NODE_ENV === "production") {
    throw new Error(
      "DATABASE_URL is not set while running in production. " +
        "Embedded PGlite must never serve production traffic because its data lives " +
        "on an ephemeral filesystem and is lost on every redeploy. " +
        "Set DATABASE_URL to a hosted Postgres connection string (see deploy/README.md), " +
        "or run with NODE_ENV unset or set to development.",
    );
  }

  const db = url ? await createPostgres(url) : await createPglite();

  if (options.autoMigrate) {
    await runMigrations(db);
  }

  return db;
}

/** Returns the shared database connection (one per server process). */
export function getDb(): Promise<Database> {
  if (!globalForDb.__jbDb) {
    // Local development should just work after `npm install`.
    // In production, run `npm run db:migrate` before deploying.
    globalForDb.__jbDb = connectDb({
      autoMigrate: process.env.NODE_ENV !== "production",
    }).catch((error) => {
      globalForDb.__jbDb = undefined;
      throw error;
    });
  }
  return globalForDb.__jbDb;
}

/** Applies every not-yet-applied .sql file in db/migrations, in name order. */
export async function runMigrations(db: Database): Promise<string[]> {
  await db.exec(`
    create table if not exists schema_migrations (
      filename   text primary key,
      applied_at timestamptz not null default now()
    )
  `);

  const dir = path.join(process.cwd(), "db", "migrations");
  if (!fs.existsSync(dir)) return [];

  const applied = new Set(
    (await db.query<{ filename: string }>("select filename from schema_migrations")).map(
      (row) => row.filename,
    ),
  );

  const ran: string[] = [];
  const files = fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".sql"))
    .sort();

  for (const file of files) {
    if (applied.has(file)) continue;

    const sql = fs.readFileSync(path.join(dir, file), "utf8");
    await db.transaction(async (tx) => {
      await tx.exec(sql);
      await tx.query("insert into schema_migrations (filename) values ($1)", [file]);
    });
    ran.push(file);
  }

  return ran;
}

/** Convenience helper for single-row lookups. */
export async function queryOne<T = Row>(
  sql: string,
  params: readonly unknown[] = [],
): Promise<T | null> {
  const db = await getDb();
  const rows = await db.query<T>(sql, params);
  return rows[0] ?? null;
}
