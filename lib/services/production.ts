import { getDb } from "@/lib/db";
import { getSettings } from "@/lib/services/settings";

export type ProductionRow = {
  id: number;
  productionDate: string;
  productId: number;
  productName: string;
  micron: number;
  pieceWeightG: number;
  materialTypeId: number;
  materialType: string;
  materialMicron: number;
  materialWeightKg: number;
  enteredUnit: "kg" | "ton";
  enteredWeight: number;
  wastagePct: number;
  /** Sheet/shot weight in grams. Null on legacy piece-weight runs. */
  shotWeightG: number | null;
  /** Mould cavities per shot. Null on legacy piece-weight runs. */
  cavities: number | null;
  /** Runner scrap + rejected pieces, in kilograms. */
  calculatedWastageKg: number;
  /** Raw material left after the last complete shot, in kilograms. */
  leftoverMaterialKg: number;
  calculatedPieces: number;
  actualPieces: number;
  notes: string | null;
  createdByName: string | null;
};

export type ProductionInput = {
  productionDate: string;
  productId: number;
  productName: string;
  micron: number;
  pieceWeightG: number;
  materialTypeId: number;
  materialMicron: number;
  materialWeightKg: number;
  enteredUnit: "kg" | "ton";
  enteredWeight: number;
  wastagePct: number;
  shotWeightG: number | null;
  cavities: number | null;
  calculatedWastageKg: number;
  leftoverMaterialKg: number;
  calculatedPieces: number;
  actualPieces: number;
  notes: string | null;
  createdBy: number;
};

export type ProductionFilters = {
  search?: string;
  productId?: number;
  from?: string;
  to?: string;
  limit?: number;
};

export type ProductionSummary = {
  runs: number;
  actualPieces: number;
  calculatedPieces: number;
  materialKg: number;
  /** Runner scrap + rejected pieces across every run, in kilograms. */
  wastageKg: number;
  /** Total wastage as a share of the material consumed. */
  avgWastagePct: number;
};

function num(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

type ProductionDbRow = {
  id: number;
  production_date: string;
  product_id: number;
  product_name: string;
  micron: number;
  piece_weight_g: string | number;
  material_type_id: number;
  material_type: string;
  material_micron: number;
  material_weight_kg: string | number;
  entered_unit: "kg" | "ton";
  entered_weight: string | number;
  wastage_pct: string | number;
  shot_weight_g: string | number | null;
  cavities: number | string | null;
  calculated_wastage_kg: string | number;
  leftover_material_kg: string | number;
  calculated_pieces: number | string;
  actual_pieces: number | string;
  notes: string | null;
  created_by_name: string | null;
};

const PRODUCTION_SELECT = `
  select pr.id,
         to_char(pr.production_date, 'YYYY-MM-DD') as production_date,
         pr.product_id,
         pr.product_name,
         pr.micron,
         pr.piece_weight_g::text as piece_weight_g,
         pr.material_type_id,
         mt.name as material_type,
         pr.material_micron,
         pr.material_weight_kg::text as material_weight_kg,
         pr.entered_unit,
         pr.entered_weight::text as entered_weight,
         pr.wastage_pct::text as wastage_pct,
         pr.shot_weight_g::text as shot_weight_g,
         pr.cavities,
         pr.calculated_wastage_kg::text as calculated_wastage_kg,
         pr.leftover_material_kg::text as leftover_material_kg,
         pr.calculated_pieces,
         pr.actual_pieces,
         pr.notes,
         u.name as created_by_name
    from production_runs pr
    join material_types mt on mt.id = pr.material_type_id
    left join users u on u.id = pr.created_by
`;

function mapProduction(row: ProductionDbRow): ProductionRow {
  return {
    id: row.id,
    productionDate: row.production_date,
    productId: row.product_id,
    productName: row.product_name,
    micron: num(row.micron),
    pieceWeightG: num(row.piece_weight_g),
    materialTypeId: row.material_type_id,
    materialType: row.material_type,
    materialMicron: num(row.material_micron),
    materialWeightKg: num(row.material_weight_kg),
    enteredUnit: row.entered_unit,
    enteredWeight: num(row.entered_weight),
    wastagePct: num(row.wastage_pct),
    shotWeightG: row.shot_weight_g === null ? null : num(row.shot_weight_g),
    cavities: row.cavities === null ? null : num(row.cavities),
    calculatedWastageKg: num(row.calculated_wastage_kg),
    leftoverMaterialKg: num(row.leftover_material_kg),
    calculatedPieces: num(row.calculated_pieces),
    actualPieces: num(row.actual_pieces),
    notes: row.notes,
    createdByName: row.created_by_name,
  };
}

export async function listProductions(
  filters: ProductionFilters = {},
): Promise<ProductionRow[]> {
  const db = await getDb();
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.search) {
    params.push(`%${filters.search}%`);
    const placeholder = `$${params.length}`;
    conditions.push(
      `(pr.product_name ilike ${placeholder} or mt.name ilike ${placeholder} or coalesce(pr.notes, '') ilike ${placeholder})`,
    );
  }

  if (filters.productId) {
    params.push(filters.productId);
    conditions.push(`pr.product_id = $${params.length}`);
  }

  if (filters.from) {
    params.push(filters.from);
    conditions.push(`pr.production_date >= $${params.length}::date`);
  }

  if (filters.to) {
    params.push(filters.to);
    conditions.push(`pr.production_date <= $${params.length}::date`);
  }

  const limit = Math.min(Math.max(filters.limit ?? 100, 1), 500);
  params.push(limit);

  const rows = await db.query<ProductionDbRow>(
    `${PRODUCTION_SELECT}
     ${conditions.length ? `where ${conditions.join(" and ")}` : ""}
      order by pr.production_date desc, pr.id desc
      limit $${params.length}`,
    params,
  );

  return rows.map(mapProduction);
}

export async function getProductionById(id: number): Promise<ProductionRow | null> {
  const db = await getDb();
  const rows = await db.query<ProductionDbRow>(
    `${PRODUCTION_SELECT} where pr.id = $1 limit 1`,
    [id],
  );
  return rows[0] ? mapProduction(rows[0]) : null;
}

export async function getRecentProductions(limit = 5): Promise<ProductionRow[]> {
  return listProductions({ limit });
}

export async function getProductionSummary(): Promise<ProductionSummary> {
  const db = await getDb();
  const rows = await db.query<{
    runs: number | string;
    actual_pieces: number | string;
    calculated_pieces: number | string;
    material_kg: number | string;
    wastage_kg: number | string;
    avg_wastage: number | string;
  }>(
    `select count(*)::int as runs,
            coalesce(sum(actual_pieces), 0)::int as actual_pieces,
            coalesce(sum(calculated_pieces), 0)::int as calculated_pieces,
            coalesce(sum(material_weight_kg), 0)::text as material_kg,
            coalesce(sum(calculated_wastage_kg), 0)::text as wastage_kg,
            case
              when coalesce(sum(material_weight_kg), 0) > 0
                then (sum(calculated_wastage_kg) / sum(material_weight_kg) * 100)::text
              else '0'
            end as avg_wastage
       from production_runs`,
  );

  const row = rows[0];
  return {
    runs: num(row?.runs),
    actualPieces: num(row?.actual_pieces),
    calculatedPieces: num(row?.calculated_pieces),
    materialKg: num(row?.material_kg),
    wastageKg: num(row?.wastage_kg),
    avgWastagePct: num(row?.avg_wastage),
  };
}

/** Material available for a type + micron, optionally ignoring one production run. */
export async function getAvailableMaterialKg(
  materialTypeId: number,
  materialMicron: number,
  excludeProductionId?: number,
): Promise<number> {
  const db = await getDb();
  const rows = await db.query<{ available: string | number }>(
    `select (
       coalesce((select sum(weight_kg) from material_receipts
                  where material_type_id = $1 and micron = $2), 0)
       - coalesce((select sum(material_weight_kg) from production_runs
                    where material_type_id = $1 and material_micron = $2
                      and ($3::int is null or id <> $3)), 0)
     )::text as available`,
    [materialTypeId, materialMicron, excludeProductionId ?? null],
  );

  return num(rows[0]?.available);
}

export async function getDefaultWastagePct(): Promise<number> {
  const settings = await getSettings();
  return settings.defaultWastagePct;
}

export async function createProduction(input: ProductionInput): Promise<number> {
  const db = await getDb();
  const rows = await db.query<{ id: number }>(
    `insert into production_runs
       (production_date, product_id, product_name, micron, piece_weight_g,
        material_type_id, material_micron, material_weight_kg, entered_unit,
        entered_weight, wastage_pct, shot_weight_g, cavities,
        calculated_wastage_kg, leftover_material_kg, calculated_pieces,
        actual_pieces, notes, created_by)
     values ($1::date, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
             $14, $15, $16, $17, $18, $19)
     returning id`,
    [
      input.productionDate,
      input.productId,
      input.productName,
      input.micron,
      input.pieceWeightG,
      input.materialTypeId,
      input.materialMicron,
      input.materialWeightKg,
      input.enteredUnit,
      input.enteredWeight,
      input.wastagePct,
      input.shotWeightG,
      input.cavities,
      input.calculatedWastageKg,
      input.leftoverMaterialKg,
      input.calculatedPieces,
      input.actualPieces,
      input.notes,
      input.createdBy,
    ],
  );

  return num(rows[0]?.id);
}

export async function updateProduction(id: number, input: ProductionInput): Promise<void> {
  const db = await getDb();
  await db.query(
    `update production_runs
        set production_date = $1::date,
            product_id = $2,
            product_name = $3,
            micron = $4,
            piece_weight_g = $5,
            material_type_id = $6,
            material_micron = $7,
            material_weight_kg = $8,
            entered_unit = $9,
            entered_weight = $10,
            wastage_pct = $11,
            shot_weight_g = $12,
            cavities = $13,
            calculated_wastage_kg = $14,
            leftover_material_kg = $15,
            calculated_pieces = $16,
            actual_pieces = $17,
            notes = $18,
            updated_at = now()
      where id = $19`,
    [
      input.productionDate,
      input.productId,
      input.productName,
      input.micron,
      input.pieceWeightG,
      input.materialTypeId,
      input.materialMicron,
      input.materialWeightKg,
      input.enteredUnit,
      input.enteredWeight,
      input.wastagePct,
      input.shotWeightG,
      input.cavities,
      input.calculatedWastageKg,
      input.leftoverMaterialKg,
      input.calculatedPieces,
      input.actualPieces,
      input.notes,
      id,
    ],
  );
}

export async function deleteProduction(id: number): Promise<void> {
  const db = await getDb();
  await db.query("delete from production_runs where id = $1", [id]);
}
