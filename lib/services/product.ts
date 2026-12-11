import { getDb, type Queryable } from "@/lib/db";

export type ProductVariant = {
  id: number;
  micron: number;
  weightG: number;
  salePrice: number | null;
  wholesalePrice: number | null;
};

export type ProductRow = {
  id: number;
  name: string;
  sku: string | null;
  category: string | null;
  notes: string | null;
  lowStockPcs: number;
  active: boolean;
  variants: ProductVariant[];
};

export type ProductFilters = {
  search?: string;
  category?: string;
  includeArchived?: boolean;
  limit?: number;
};

export type ProductInput = {
  name: string;
  sku: string | null;
  category: string | null;
  notes: string | null;
  lowStockPcs: number;
  active: boolean;
  variants: {
    micron: number;
    weightG: number;
    salePrice: number | null;
    wholesalePrice: number | null;
  }[];
};

export type ProductSummary = {
  activeProducts: number;
  totalProducts: number;
  variants: number;
  categories: number;
};

export type FinishedStockRow = {
  productId: number;
  productName: string;
  micron: number;
  weightG: number;
  salePrice: number | null;
  stockPieces: number;
};

function num(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function numOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

type ProductDbRow = {
  id: number;
  name: string;
  sku: string | null;
  category: string | null;
  notes: string | null;
  low_stock_pcs: number | string;
  active: boolean;
};

type VariantDbRow = {
  id: number;
  product_id: number;
  micron: number;
  weight_g: string | number;
  sale_price: string | number | null;
  wholesale_price: string | number | null;
};

async function variantsFor(productIds: number[]): Promise<Map<number, ProductVariant[]>> {
  const grouped = new Map<number, ProductVariant[]>();
  if (productIds.length === 0) return grouped;

  const db = await getDb();
  const placeholders = productIds.map((_, index) => `$${index + 1}`).join(", ");
  const rows = await db.query<VariantDbRow>(
    `select id, product_id, micron, weight_g::text as weight_g,
            sale_price::text as sale_price, wholesale_price::text as wholesale_price
       from product_microns
      where product_id in (${placeholders})
      order by micron asc`,
    productIds,
  );

  for (const row of rows) {
    const list = grouped.get(row.product_id) ?? [];
    list.push({
      id: row.id,
      micron: num(row.micron),
      weightG: num(row.weight_g),
      salePrice: numOrNull(row.sale_price),
      wholesalePrice: numOrNull(row.wholesale_price),
    });
    grouped.set(row.product_id, list);
  }

  return grouped;
}

export async function listProducts(filters: ProductFilters = {}): Promise<ProductRow[]> {
  const db = await getDb();
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.search) {
    params.push(`%${filters.search}%`);
    const placeholder = `$${params.length}`;
    conditions.push(
      `(p.name ilike ${placeholder} or coalesce(p.sku, '') ilike ${placeholder} or coalesce(p.category, '') ilike ${placeholder} or coalesce(p.notes, '') ilike ${placeholder})`,
    );
  }

  if (filters.category) {
    params.push(filters.category);
    conditions.push(`lower(p.category) = lower($${params.length})`);
  }

  if (!filters.includeArchived) {
    conditions.push("p.active = true");
  }

  const limit = Math.min(Math.max(filters.limit ?? 200, 1), 500);
  params.push(limit);

  const rows = await db.query<ProductDbRow>(
    `select p.id, p.name, p.sku, p.category, p.notes, p.low_stock_pcs, p.active
       from products p
      ${conditions.length ? `where ${conditions.join(" and ")}` : ""}
      order by p.active desc, p.name asc
      limit $${params.length}`,
    params,
  );

  const variants = await variantsFor(rows.map((row) => row.id));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    sku: row.sku,
    category: row.category,
    notes: row.notes,
    lowStockPcs: num(row.low_stock_pcs),
    active: row.active,
    variants: variants.get(row.id) ?? [],
  }));
}

export async function getProductById(id: number): Promise<ProductRow | null> {
  const db = await getDb();
  const rows = await db.query<ProductDbRow>(
    `select id, name, sku, category, notes, low_stock_pcs, active
       from products where id = $1 limit 1`,
    [id],
  );

  const row = rows[0];
  if (!row) return null;

  const variants = await variantsFor([row.id]);

  return {
    id: row.id,
    name: row.name,
    sku: row.sku,
    category: row.category,
    notes: row.notes,
    lowStockPcs: num(row.low_stock_pcs),
    active: row.active,
    variants: variants.get(row.id) ?? [],
  };
}

export async function listCategories(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.query<{ category: string }>(
    `select distinct category
       from products
      where category is not null and category <> ''
      order by category asc`,
  );
  return rows.map((row) => row.category);
}

export async function getProductSummary(): Promise<ProductSummary> {
  const db = await getDb();
  const rows = await db.query<{
    active_products: number | string;
    total_products: number | string;
    variants: number | string;
    categories: number | string;
  }>(
    `select
       (select count(*) from products where active = true)::int as active_products,
       (select count(*) from products)::int as total_products,
       (select count(*) from product_microns)::int as variants,
       (select count(distinct category) from products
         where category is not null and category <> '')::int as categories`,
  );

  const row = rows[0];
  return {
    activeProducts: num(row?.active_products),
    totalProducts: num(row?.total_products),
    variants: num(row?.variants),
    categories: num(row?.categories),
  };
}

/**
 * Finished goods stock.
 *
 * Stock is derived: pieces produced minus pieces dispatched. Every dispatch and
 * production edit recalculates this automatically.
 */
export async function getFinishedStock(): Promise<FinishedStockRow[]> {
  const db = await getDb();
  const rows = await db.query<{
    product_id: number;
    product_name: string;
    micron: number;
    weight_g: string | number;
    sale_price: string | number | null;
    stock_pieces: number | string;
  }>(
    `select p.id as product_id,
            p.name as product_name,
            pm.micron,
            pm.weight_g::text as weight_g,
            pm.sale_price::text as sale_price,
            (
              coalesce((select sum(pr.actual_pieces) from production_runs pr
                         where pr.product_id = p.id and pr.micron = pm.micron), 0)
              - coalesce((select sum(d.quantity) from dispatches d
                           where d.product_id = p.id and d.micron = pm.micron), 0)
            )::int as stock_pieces
       from products p
       join product_microns pm on pm.product_id = p.id
      where p.active = true
      order by p.name asc, pm.micron asc`,
  );

  return rows.map((row) => ({
    productId: row.product_id,
    productName: row.product_name,
    micron: num(row.micron),
    weightG: num(row.weight_g),
    salePrice: numOrNull(row.sale_price),
    stockPieces: num(row.stock_pieces),
  }));
}

/**
 * Pieces available for one product + micron, optionally ignoring a production
 * run or dispatch. Used by both actions to keep stock from going negative.
 */
export async function getFinishedPiecesFor(
  productId: number,
  micron: number,
  options: { excludeProductionId?: number; excludeDispatchId?: number } = {},
): Promise<number> {
  const db = await getDb();
  const rows = await db.query<{ available: string | number }>(
    `select (
       coalesce((select sum(actual_pieces) from production_runs
                  where product_id = $1 and micron = $2
                    and ($3::int is null or id <> $3)), 0)
       - coalesce((select sum(quantity) from dispatches
                    where product_id = $1 and micron = $2
                      and ($4::int is null or id <> $4)), 0)
     )::text as available`,
    [
      productId,
      micron,
      options.excludeProductionId ?? null,
      options.excludeDispatchId ?? null,
    ],
  );

  return num(rows[0]?.available);
}

export async function skuExists(sku: string, excludeProductId?: number): Promise<boolean> {
  const db = await getDb();
  const rows = await db.query<{ id: number }>(
    "select id from products where lower(sku) = lower($1) and ($2::int is null or id <> $2) limit 1",
    [sku, excludeProductId ?? null],
  );
  return rows.length > 0;
}

async function insertVariants(
  tx: Queryable,
  productId: number,
  variants: ProductInput["variants"],
): Promise<void> {
  for (const variant of variants) {
    await tx.query(
      `insert into product_microns (product_id, micron, weight_g, sale_price, wholesale_price)
       values ($1, $2, $3, $4, $5)`,
      [
        productId,
        variant.micron,
        variant.weightG,
        variant.salePrice,
        variant.wholesalePrice,
      ],
    );
  }
}

export async function createProduct(input: ProductInput): Promise<number> {
  const db = await getDb();

  return db.transaction(async (tx) => {
    const rows = await tx.query<{ id: number }>(
      `insert into products (name, sku, category, notes, low_stock_pcs, active)
       values ($1, $2, $3, $4, $5, $6)
       returning id`,
      [input.name, input.sku, input.category, input.notes, input.lowStockPcs, input.active],
    );

    const id = num(rows[0]?.id);
    await insertVariants(tx, id, input.variants);
    return id;
  });
}

export async function updateProduct(id: number, input: ProductInput): Promise<void> {
  const db = await getDb();

  await db.transaction(async (tx) => {
    await tx.query(
      `update products
          set name = $1, sku = $2, category = $3, notes = $4,
              low_stock_pcs = $5, active = $6, updated_at = now()
        where id = $7`,
      [input.name, input.sku, input.category, input.notes, input.lowStockPcs, input.active, id],
    );

    // Variants are small and fully editable. History in later phases stores a
    // snapshot of the micron and weight, so replacing them is safe.
    await tx.query("delete from product_microns where product_id = $1", [id]);
    await insertVariants(tx, id, input.variants);
  });
}

export async function setProductActive(id: number, active: boolean): Promise<void> {
  const db = await getDb();
  await db.query("update products set active = $1, updated_at = now() where id = $2", [
    active,
    id,
  ]);
}
