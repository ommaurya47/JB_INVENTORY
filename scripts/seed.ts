import { loadEnvLocal } from "./env";

loadEnvLocal();

import { connectDb, runMigrations } from "../lib/db";
import { hashPassword } from "../lib/auth/password";

async function main(): Promise<void> {
  const db = await connectDb({ autoMigrate: false });
  await runMigrations(db);

  const name = process.env.SEED_ADMIN_NAME?.trim() || "JB Admin";
  const email = (process.env.SEED_ADMIN_EMAIL?.trim() || "admin@jbinventory.local").toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || "admin12345";

  const existing = await db.query<{ id: number }>(
    "select id from users where lower(email) = $1 limit 1",
    [email],
  );

  if (existing.length > 0) {
    console.log(`Admin account already exists: ${email}`);
  } else {
    const passwordHash = await hashPassword(password);
    await db.query(
      `insert into users (name, email, password_hash, role)
       values ($1, $2, $3, 'admin')`,
      [name, email, passwordHash],
    );

    console.log("Created the first admin account:");
    console.log(`  Email:    ${email}`);
    console.log(`  Password: ${password}`);
    console.log("Change this password after signing in (Account -> Change password).");
  }

  await db.query(
    `insert into settings (key, value)
     values ('company_name', 'JB Inventory'), ('currency', 'INR'), ('default_wastage_pct', '3')
     on conflict (key) do nothing`,
  );

  await db.close();
}

main().catch((error) => {
  console.error("Seeding failed:", error);
  process.exitCode = 1;
});
