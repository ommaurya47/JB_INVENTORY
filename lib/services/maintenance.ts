import { getDb, type Queryable } from "@/lib/db";

/**
 * Clean-slate maintenance for test/demo data.
 *
 * Deletes every business record (dispatches, production, receipts, products and
 * suppliers) plus any custom material types, while keeping:
 *  - user accounts and their sessions,
 *  - company settings (name, currency, default wastage),
 *  - the built-in RPET / MPET / APET material types.
 */

const DEFAULT_MATERIAL_TYPES = ["rpet", "mpet", "apet"] as const;

export type WorkspaceCounts = {
  products: number;
  productMicrons: number;
  suppliers: number;
  receipts: number;
  productions: number;
  dispatches: number;
  customMaterialTypes: number;
  users: number;
};

type CountRow = {
  products: number | string;
  product_microns: number | string;
  suppliers: number | string;
  receipts: number | string;
  productions: number | string;
  dispatches: number | string;
  custom_material_types: number | string;
  users: number | string;
};

function num(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

const COUNT_SQL = `
  select (select count(*)::int from products) as products,
         (select count(*)::int from product_microns) as product_microns,
         (select count(*)::int from suppliers) as suppliers,
         (select count(*)::int from material_receipts) as receipts,
         (select count(*)::int from production_runs) as productions,
         (select count(*)::int from dispatches) as dispatches,
         (select count(*)::int from material_types
           where lower(name) not in ('rpet', 'mpet', 'apet')) as custom_material_types,
         (select count(*)::int from users) as users
`;

async function countsFrom(db: Queryable): Promise<WorkspaceCounts> {
  const rows = await db.query<CountRow>(COUNT_SQL);
  const row = rows[0];

  return {
    products: num(row?.products),
    productMicrons: num(row?.product_microns),
    suppliers: num(row?.suppliers),
    receipts: num(row?.receipts),
    productions: num(row?.productions),
    dispatches: num(row?.dispatches),
    customMaterialTypes: num(row?.custom_material_types),
    users: num(row?.users),
  };
}

export async function getWorkspaceCounts(): Promise<WorkspaceCounts> {
  const db = await getDb();
  return countsFrom(db);
}

export type ResetResult = {
  deletedProducts: number;
  deletedProductMicrons: number;
  deletedSuppliers: number;
  deletedReceipts: number;
  deletedProductions: number;
  deletedDispatches: number;
  deletedMaterialTypes: number;
};

/** Deletes all test/demo business records in one transaction. */
export async function resetWorkspaceData(): Promise<ResetResult> {
  const db = await getDb();

  return db.transaction(async (tx) => {
    const before = await countsFrom(tx);

    // Order matters: children first. Products use ON DELETE RESTRICT from
    // production and dispatch, so those rows must go before the products.
    await tx.query("delete from dispatches");
    await tx.query("delete from production_runs");
    await tx.query("delete from material_receipts");
    await tx.query("delete from products"); // product_microns cascade
    await tx.query("delete from suppliers");

    const placeholders = DEFAULT_MATERIAL_TYPES.map((_, index) => `$${index + 1}`).join(", ");
    await tx.query(
      `delete from material_types where lower(name) not in (${placeholders})`,
      DEFAULT_MATERIAL_TYPES,
    );

    // Clear transient sign-in counters so a fresh test starts clean.
    await tx.query("delete from login_attempts");

    return {
      deletedProducts: before.products,
      deletedProductMicrons: before.productMicrons,
      deletedSuppliers: before.suppliers,
      deletedReceipts: before.receipts,
      deletedProductions: before.productions,
      deletedDispatches: before.dispatches,
      deletedMaterialTypes: before.customMaterialTypes,
    };
  });
}
