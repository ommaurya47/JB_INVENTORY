import { cache } from "react";
import { getDb } from "@/lib/db";
import {
  clampWastagePct,
  DEFAULT_WASTAGE_PCT,
  type SettingsInput,
} from "@/lib/settings";

export type AppSettings = {
  companyName: string;
  companyAddress: string;
  companyLogoUrl: string;
  currency: string;
  defaultWastagePct: number;
};

const DEFAULTS: AppSettings = {
  companyName: "JB Inventory",
  companyAddress: "",
  companyLogoUrl: "",
  currency: "INR",
  defaultWastagePct: DEFAULT_WASTAGE_PCT,
};

/** Reads the settings once per request and fills any missing values. */
export const getSettings = cache(async (): Promise<AppSettings> => {
  const db = await getDb();
  const rows = await db.query<{ key: string; value: string }>(
    `select key, value
       from settings
      where key in (
        'company_name',
        'company_address',
        'company_logo_url',
        'currency',
        'default_wastage_pct'
      )`,
  );

  const values = new Map(rows.map((row) => [row.key, row.value]));
  const companyName = values.get("company_name")?.trim();
  const currency = values.get("currency")?.trim();

  return {
    companyName: companyName || DEFAULTS.companyName,
    companyAddress: values.get("company_address")?.trim() || DEFAULTS.companyAddress,
    companyLogoUrl: values.get("company_logo_url")?.trim() || DEFAULTS.companyLogoUrl,
    currency: currency || DEFAULTS.currency,
    defaultWastagePct: clampWastagePct(Number(values.get("default_wastage_pct"))),
  };
});

export async function updateSettings(input: SettingsInput): Promise<void> {
  const db = await getDb();

  await db.transaction(async (tx) => {
    await tx.query(
      `insert into settings (key, value, updated_at)
       values ('company_name', $1, now())
       on conflict (key) do update
          set value = excluded.value, updated_at = now()`,
      [input.companyName],
    );

    await tx.query(
      `insert into settings (key, value, updated_at)
       values ('company_address', $1, now())
       on conflict (key) do update
          set value = excluded.value, updated_at = now()`,
      [input.companyAddress],
    );

    await tx.query(
      `insert into settings (key, value, updated_at)
       values ('company_logo_url', $1, now())
       on conflict (key) do update
          set value = excluded.value, updated_at = now()`,
      [input.companyLogoUrl],
    );

    await tx.query(
      `insert into settings (key, value, updated_at)
       values ('default_wastage_pct', $1, now())
       on conflict (key) do update
          set value = excluded.value, updated_at = now()`,
      [String(input.defaultWastagePct)],
    );
  });
}

export async function getDatabaseKind(): Promise<"pglite" | "postgres"> {
  const db = await getDb();
  return db.kind;
}
