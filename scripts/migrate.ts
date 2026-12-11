import { loadEnvLocal } from "./env";

loadEnvLocal();

import { connectDb, runMigrations } from "../lib/db";

async function main(): Promise<void> {
  const db = await connectDb({ autoMigrate: false });
  const ran = await runMigrations(db);

  if (ran.length === 0) {
    console.log("Database is up to date. Nothing to migrate.");
  } else {
    console.log("Applied migrations:");
    for (const file of ran) console.log(`  ✓ ${file}`);
  }

  await db.close();
}

main().catch((error) => {
  console.error("Migration failed:", error);
  process.exitCode = 1;
});
