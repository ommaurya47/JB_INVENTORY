import { getDb } from "@/lib/db";
import { todayISO } from "@/lib/format";
import {
  RECEIPT_STATUS_LABELS,
  receiptBalance,
  receiptStatus,
  type ReceiptStatus,
} from "@/lib/receipts";
import {
  EMPTY_REPORT_FILTERS,
  type DateRange,
  type ReportFilters,
  type TrendGranularity,
} from "@/lib/reports";

/**
 * Read-only aggregates and detail registers for the reports screen and exports.
 *
 * Every query filters on a closed date range, so the screen and the exported
 * file always describe exactly the same period. The same filter builder is
 * shared by the aggregate reports and the registers, which keeps totals and
 * rows consistent.
 */

export type ReportSummary = {
  productionRuns: number;
  piecesProduced: number;
  calculatedPieces: number;
  materialConsumedKg: number;
  /** Runner scrap + rejected pieces across the range, in kilograms. */
  wastageKg: number;
  /** Total wastage as a share of the material consumed. */
  avgWastagePct: number;
  dispatches: number;
  piecesDispatched: number;
  salePieces: number;
  wholesalePieces: number;
  revenue: number;
  saleRevenue: number;
  wholesaleRevenue: number;
};

export type ProductionByProductRow = {
  productName: string;
  micron: number;
  runs: number;
  materialKg: number;
  calculatedPieces: number;
  actualPieces: number;
  wastageKg: number;
  avgWastagePct: number;
};

export type MaterialConsumptionRow = {
  materialType: string;
  micron: number;
  runs: number;
  kg: number;
  sharePct: number;
};

export type SalesByProductRow = {
  productName: string;
  micron: number;
  dispatches: number;
  pieces: number;
  salePieces: number;
  wholesalePieces: number;
  amount: number;
};

export type SalesByRecipientRow = {
  recipient: string;
  dispatches: number;
  pieces: number;
  amount: number;
  lastDispatch: string;
};

export type SalesByUserRow = {
  userName: string;
  dispatches: number;
  pieces: number;
  amount: number;
};

export type TrendRow = {
  /** YYYY-MM-DD for daily/weekly buckets, YYYY-MM for monthly buckets. */
  period: string;
  productionRuns: number;
  piecesProduced: number;
  materialKg: number;
  wastageKg: number;
  dispatches: number;
  piecesDispatched: number;
  revenue: number;
};

export type ProductionRegisterRow = {
  id: number;
  productionDate: string;
  productName: string;
  micron: number;
  materialType: string;
  materialMicron: number;
  materialKg: number;
  calculatedPieces: number;
  actualPieces: number;
  wastageKg: number;
  wastagePct: number;
  notes: string | null;
  createdByName: string | null;
};

export type DispatchRegisterRow = {
  id: number;
  dispatchDate: string;
  recipient: string;
  productName: string;
  micron: number;
  channel: "sale" | "wholesale";
  quantity: number;
  ratePerPiece: number | null;
  baseAmount: number | null;
  gstPct: number;
  gstAmount: number;
  amount: number | null;
  paidAmount: number;
  outstandingAmount: number;
  status: ReceiptStatus;
  dueDate: string | null;
  notes: string | null;
  createdByName: string | null;
};

export type PurchaseRegisterRow = {
  id: number;
  receiptDate: string;
  billNo: string;
  supplierName: string | null;
  materialType: string;
  micron: number;
  weightKg: number;
  ratePerKg: number | null;
  baseAmount: number | null;
  gstPct: number;
  gstAmount: number;
  totalAmount: number | null;
  paidAmount: number;
  outstandingAmount: number;
  status: ReceiptStatus;
  dueDate: string | null;
  notes: string | null;
  createdByName: string | null;
};

export type RawMaterialStockRow = {
  materialType: string;
  micron: number;
  stockKg: number;
  avgRatePerKg: number;
  valueInr: number;
  receiptCount: number;
  lastReceipt: string | null;
};

export type FinishedStockReportRow = {
  productId: number;
  productName: string;
  micron: number;
  weightG: number;
  stockPieces: number;
  stockKg: number;
  unitValue: number;
  valueInr: number;
  lowStockPcs: number;
};

export type LowStockRow = {
  productName: string;
  micron: number;
  stockPieces: number;
  lowStockPcs: number;
  shortfallPieces: number;
  stockKg: number;
};

export type RawMaterialAgingRow = {
  materialType: string;
  micron: number;
  upTo30Kg: number;
  days31To60Kg: number;
  days61To90Kg: number;
  over90Kg: number;
  totalKg: number;
};

export type FinishedGoodsAgingRow = {
  productName: string;
  micron: number;
  upTo30Kg: number;
  days31To60Kg: number;
  days61To90Kg: number;
  over90Kg: number;
  totalKg: number;
};

export type SupplierPayableRow = {
  supplierName: string;
  bills: number;
  billed: number;
  paid: number;
  outstanding: number;
  overdue: number;
  oldestDue: string | null;
};

export type CustomerReceivableRow = {
  recipient: string;
  bills: number;
  pieces: number;
  billed: number;
  received: number;
  outstanding: number;
  overdue: number;
  oldestDue: string | null;
};

export type OverdueReceivableRow = {
  dispatchDate: string;
  recipient: string;
  productName: string;
  micron: number;
  reference: string;
  dueDate: string;
  daysOverdue: number;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
};

export type OverduePayableRow = {
  receiptDate: string;
  supplierName: string;
  billNo: string;
  materialType: string;
  micron: number;
  dueDate: string;
  daysOverdue: number;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
};

export type GstSummaryRow = {
  month: string;
  taxableSales: number;
  outputGst: number;
  taxablePurchases: number;
  inputGst: number;
  netGst: number;
};

export type RevenueVsCostRow = {
  month: string;
  revenue: number;
  estimatedCost: number;
  grossMargin: number;
  marginPct: number;
};

export type ProfitByProductRow = {
  productName: string;
  micron: number;
  pieces: number;
  dispatchedKg: number;
  revenue: number;
  estimatedCost: number;
  grossMargin: number;
  marginPct: number;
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

type ReportSql = {
  params: unknown[];
  production: string[];
  dispatch: string[];
  receipt: string[];
};

function newReportSql(range: DateRange): ReportSql {
  return {
    params: [range.from, range.to],
    production: ["pr.production_date between $1::date and $2::date"],
    dispatch: ["d.dispatch_date between $1::date and $2::date"],
    receipt: ["r.receipt_date between $1::date and $2::date"],
  };
}

/** Stock and outstanding-money reports are stated as at the end of the range. */
function newAsOfSql(range: DateRange): ReportSql {
  return {
    params: [range.to],
    production: ["pr.production_date <= $1::date"],
    dispatch: ["d.dispatch_date <= $1::date"],
    receipt: ["r.receipt_date <= $1::date"],
  };
}

function addParam(sql: ReportSql, value: unknown): string {
  sql.params.push(value);
  return `$${sql.params.length}`;
}

/** Stock filters that make sense for raw material: micron and material type. */
function applyRawMaterialFilters(sql: ReportSql, filters: ReportFilters): void {
  if (filters.micron) {
    const placeholder = addParam(sql, filters.micron);
    sql.receipt.push(`r.micron = ${placeholder}`);
    sql.production.push(`pr.material_micron = ${placeholder}`);
  }

  if (filters.materialTypeId) {
    const placeholder = addParam(sql, filters.materialTypeId);
    sql.receipt.push(`r.material_type_id = ${placeholder}`);
    sql.production.push(`pr.material_type_id = ${placeholder}`);
  }
}

function applyProductionFilters(
  sql: ReportSql,
  filters: ReportFilters,
  options: { micronColumn?: string } = {},
): void {
  const micronColumn = options.micronColumn ?? "pr.micron";

  if (filters.productId) {
    sql.production.push(`pr.product_id = ${addParam(sql, filters.productId)}`);
  }

  if (filters.micron) {
    sql.production.push(`${micronColumn} = ${addParam(sql, filters.micron)}`);
  }

  if (filters.materialTypeId) {
    sql.production.push(`pr.material_type_id = ${addParam(sql, filters.materialTypeId)}`);
  }

  if (filters.userId) {
    sql.production.push(`pr.created_by = ${addParam(sql, filters.userId)}`);
  }
}

function paymentStatusCondition(
  sql: ReportSql,
  status: ReceiptStatus,
  totalExpression: string,
  paidExpression: string,
  dueExpression: string,
  asOf: string = todayISO(),
): string {
  const settled = `${totalExpression} is not null and (${totalExpression} - ${paidExpression}) <= 0.005`;
  const outstanding = `${totalExpression} is not null and (${totalExpression} - ${paidExpression}) > 0.005`;

  switch (status) {
    case "paid":
      return settled;
    case "not_set":
      return `${totalExpression} is null`;
    case "overdue": {
      const today = addParam(sql, asOf);
      return `${outstanding} and ${dueExpression} is not null and ${dueExpression} < ${today}::date`;
    }
    case "partial": {
      const today = addParam(sql, asOf);
      return `${outstanding} and (${dueExpression} is null or ${dueExpression} >= ${today}::date) and ${paidExpression} > 0.005`;
    }
    case "unpaid": {
      const today = addParam(sql, asOf);
      return `${outstanding} and (${dueExpression} is null or ${dueExpression} >= ${today}::date) and ${paidExpression} <= 0.005`;
    }
  }
}

const DISPATCH_PAID =
  "coalesce((select sum(dp.amount) from dispatch_payments dp where dp.dispatch_id = d.id), 0)";
const RECEIPT_PAID =
  "coalesce((select sum(rp.amount) from receipt_payments rp where rp.receipt_id = r.id), 0)";

function sqlParam(index: number): string {
  if (!Number.isInteger(index) || index < 1) {
    throw new Error("Invalid SQL parameter index");
  }
  return `$${index}`;
}

/** Payments received up to the report date, used by as-at money reports. */
function dispatchPaidAsOf(asOfParam: number): string {
  const p = sqlParam(asOfParam);
  return `coalesce((select sum(dp.amount) from dispatch_payments dp
                    where dp.dispatch_id = d.id and dp.payment_date <= ${p}::date), 0)`;
}

/** Payments made up to the report date, used by as-at money reports. */
function receiptPaidAsOf(asOfParam: number): string {
  const p = sqlParam(asOfParam);
  return `coalesce((select sum(rp.amount) from receipt_payments rp
                    where rp.receipt_id = r.id and rp.payment_date <= ${p}::date), 0)`;
}

function applyDispatchFilters(
  sql: ReportSql,
  filters: ReportFilters,
  options: { asOf?: string; paidExpression?: string } = {},
): void {
  if (filters.productId) {
    sql.dispatch.push(`d.product_id = ${addParam(sql, filters.productId)}`);
  }

  if (filters.micron) {
    sql.dispatch.push(`d.micron = ${addParam(sql, filters.micron)}`);
  }

  if (filters.recipient) {
    sql.dispatch.push(`lower(d.recipient) = lower(${addParam(sql, filters.recipient)})`);
  }

  if (filters.channel) {
    sql.dispatch.push(`d.channel = ${addParam(sql, filters.channel)}`);
  }

  if (filters.userId) {
    sql.dispatch.push(`d.created_by = ${addParam(sql, filters.userId)}`);
  }

  if (filters.paymentStatus) {
    sql.dispatch.push(
      paymentStatusCondition(
        sql,
        filters.paymentStatus,
        "d.amount",
        options.paidExpression ?? DISPATCH_PAID,
        "d.due_date",
        options.asOf,
      ),
    );
  }
}

function applyReceiptFilters(
  sql: ReportSql,
  filters: ReportFilters,
  options: { asOf?: string; paidExpression?: string } = {},
): void {
  if (filters.micron) {
    sql.receipt.push(`r.micron = ${addParam(sql, filters.micron)}`);
  }

  if (filters.materialTypeId) {
    sql.receipt.push(`r.material_type_id = ${addParam(sql, filters.materialTypeId)}`);
  }

  if (filters.userId) {
    sql.receipt.push(`r.created_by = ${addParam(sql, filters.userId)}`);
  }

  if (filters.paymentStatus) {
    sql.receipt.push(
      paymentStatusCondition(
        sql,
        filters.paymentStatus,
        "r.total_amount",
        options.paidExpression ?? RECEIPT_PAID,
        "r.due_date",
        options.asOf,
      ),
    );
  }
}

/** Product and micron filters for finished-goods stock queries. */
function applyProductStockFilters(sql: ReportSql, filters: ReportFilters): void {
  if (filters.productId) {
    const product = addParam(sql, filters.productId);
    sql.production.push(`pr.product_id = ${product}`);
    sql.dispatch.push(`d.product_id = ${product}`);
  }

  if (filters.micron) {
    const micron = addParam(sql, filters.micron);
    sql.production.push(`pr.micron = ${micron}`);
    sql.dispatch.push(`d.micron = ${micron}`);
  }
}

function where(conditions: string[]): string {
  return conditions.length ? `where ${conditions.join(" and ")}` : "";
}

function appendLimit(sql: ReportSql, limit: number | null | undefined): string {
  if (limit === null || limit === undefined) return "";

  const safe = Math.max(1, Math.floor(limit));
  return ` limit ${addParam(sql, safe)}`;
}

export async function getReportSummary(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
): Promise<ReportSummary> {
  const db = await getDb();
  const sql = newReportSql(range);
  applyProductionFilters(sql, filters);
  applyDispatchFilters(sql, filters);

  const productionWhere = where(sql.production);
  const dispatchWhere = where(sql.dispatch);

  const rows = await db.query<{
    production_runs: number | string;
    pieces_produced: number | string;
    calculated_pieces: number | string;
    material_consumed_kg: number | string;
    wastage_kg: number | string;
    avg_wastage: number | string;
    dispatches: number | string;
    pieces_dispatched: number | string;
    sale_pieces: number | string;
    wholesale_pieces: number | string;
    revenue: number | string;
    sale_revenue: number | string;
    wholesale_revenue: number | string;
  }>(
    `select
       (select count(*)::int from production_runs pr ${productionWhere}) as production_runs,
       (select coalesce(sum(pr.actual_pieces), 0)::int from production_runs pr
         ${productionWhere}) as pieces_produced,
       (select coalesce(sum(pr.calculated_pieces), 0)::int from production_runs pr
         ${productionWhere}) as calculated_pieces,
       (select coalesce(sum(pr.material_weight_kg), 0)::text from production_runs pr
         ${productionWhere}) as material_consumed_kg,
       (select coalesce(sum(pr.calculated_wastage_kg), 0)::text from production_runs pr
         ${productionWhere}) as wastage_kg,
       (select case
                 when coalesce(sum(pr.material_weight_kg), 0) > 0
                   then (sum(pr.calculated_wastage_kg) / sum(pr.material_weight_kg) * 100)::text
                 else '0'
               end
          from production_runs pr ${productionWhere}) as avg_wastage,
       (select count(*)::int from dispatches d ${dispatchWhere}) as dispatches,
       (select coalesce(sum(d.quantity), 0)::int from dispatches d
         ${dispatchWhere}) as pieces_dispatched,
       (select coalesce(sum(case when d.channel = 'sale' then d.quantity else 0 end), 0)::int
          from dispatches d ${dispatchWhere}) as sale_pieces,
       (select coalesce(sum(case when d.channel = 'wholesale' then d.quantity else 0 end), 0)::int
          from dispatches d ${dispatchWhere}) as wholesale_pieces,
       (select coalesce(sum(d.amount), 0)::text from dispatches d
         ${dispatchWhere}) as revenue,
       (select coalesce(sum(case when d.channel = 'sale' then d.amount else 0 end), 0)::text
          from dispatches d ${dispatchWhere}) as sale_revenue,
       (select coalesce(sum(case when d.channel = 'wholesale' then d.amount else 0 end), 0)::text
          from dispatches d ${dispatchWhere}) as wholesale_revenue`,
    sql.params,
  );

  const row = rows[0];
  return {
    productionRuns: num(row?.production_runs),
    piecesProduced: num(row?.pieces_produced),
    calculatedPieces: num(row?.calculated_pieces),
    materialConsumedKg: num(row?.material_consumed_kg),
    wastageKg: num(row?.wastage_kg),
    avgWastagePct: num(row?.avg_wastage),
    dispatches: num(row?.dispatches),
    piecesDispatched: num(row?.pieces_dispatched),
    salePieces: num(row?.sale_pieces),
    wholesalePieces: num(row?.wholesale_pieces),
    revenue: num(row?.revenue),
    saleRevenue: num(row?.sale_revenue),
    wholesaleRevenue: num(row?.wholesale_revenue),
  };
}

export async function getProductionByProduct(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
): Promise<ProductionByProductRow[]> {
  const db = await getDb();
  const sql = newReportSql(range);
  applyProductionFilters(sql, filters);

  const rows = await db.query<{
    product_name: string;
    micron: number;
    runs: number | string;
    material_kg: number | string;
    calculated_pieces: number | string;
    actual_pieces: number | string;
    wastage_kg: number | string;
    avg_wastage: number | string;
  }>(
    `select pr.product_name,
            pr.micron,
            count(*)::int as runs,
            coalesce(sum(pr.material_weight_kg), 0)::text as material_kg,
            coalesce(sum(pr.calculated_pieces), 0)::int as calculated_pieces,
            coalesce(sum(pr.actual_pieces), 0)::int as actual_pieces,
            coalesce(sum(pr.calculated_wastage_kg), 0)::text as wastage_kg,
            case
              when coalesce(sum(pr.material_weight_kg), 0) > 0
                then (sum(pr.calculated_wastage_kg) / sum(pr.material_weight_kg) * 100)::text
              else '0'
            end as avg_wastage
       from production_runs pr
       ${where(sql.production)}
      group by pr.product_name, pr.micron
      order by actual_pieces desc, pr.product_name asc, pr.micron asc`,
    sql.params,
  );

  return rows.map((row) => ({
    productName: row.product_name,
    micron: num(row.micron),
    runs: num(row.runs),
    materialKg: num(row.material_kg),
    calculatedPieces: num(row.calculated_pieces),
    actualPieces: num(row.actual_pieces),
    wastageKg: num(row.wastage_kg),
    avgWastagePct: num(row.avg_wastage),
  }));
}

export async function getMaterialConsumption(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
): Promise<MaterialConsumptionRow[]> {
  const db = await getDb();
  const sql = newReportSql(range);
  applyProductionFilters(sql, filters, { micronColumn: "pr.material_micron" });

  const rows = await db.query<{
    material_type: string;
    micron: number;
    runs: number | string;
    kg: number | string;
  }>(
    `select mt.name as material_type,
            pr.material_micron as micron,
            count(*)::int as runs,
            coalesce(sum(pr.material_weight_kg), 0)::text as kg
       from production_runs pr
       join material_types mt on mt.id = pr.material_type_id
       ${where(sql.production)}
      group by mt.name, pr.material_micron
      order by kg desc, mt.name asc, pr.material_micron asc`,
    sql.params,
  );

  const total = rows.reduce((sum, row) => sum + num(row.kg), 0);

  return rows.map((row) => {
    const kg = num(row.kg);
    return {
      materialType: row.material_type,
      micron: num(row.micron),
      runs: num(row.runs),
      kg,
      sharePct: total > 0 ? (kg / total) * 100 : 0,
    };
  });
}

export async function getSalesByProduct(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
): Promise<SalesByProductRow[]> {
  const db = await getDb();
  const sql = newReportSql(range);
  applyDispatchFilters(sql, filters);

  const rows = await db.query<{
    product_name: string;
    micron: number;
    dispatches: number | string;
    pieces: number | string;
    sale_pieces: number | string;
    wholesale_pieces: number | string;
    amount: number | string;
  }>(
    `select d.product_name,
            d.micron,
            count(*)::int as dispatches,
            coalesce(sum(d.quantity), 0)::int as pieces,
            coalesce(sum(case when d.channel = 'sale' then d.quantity else 0 end), 0)::int
              as sale_pieces,
            coalesce(sum(case when d.channel = 'wholesale' then d.quantity else 0 end), 0)::int
              as wholesale_pieces,
            coalesce(sum(d.amount), 0)::text as amount
       from dispatches d
       ${where(sql.dispatch)}
      group by d.product_name, d.micron
      order by amount desc, pieces desc, d.product_name asc, d.micron asc`,
    sql.params,
  );

  return rows.map((row) => ({
    productName: row.product_name,
    micron: num(row.micron),
    dispatches: num(row.dispatches),
    pieces: num(row.pieces),
    salePieces: num(row.sale_pieces),
    wholesalePieces: num(row.wholesale_pieces),
    amount: num(row.amount),
  }));
}

export async function getSalesByRecipient(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
): Promise<SalesByRecipientRow[]> {
  const db = await getDb();
  const sql = newReportSql(range);
  applyDispatchFilters(sql, filters);

  const rows = await db.query<{
    recipient: string;
    dispatches: number | string;
    pieces: number | string;
    amount: number | string;
    last_dispatch: string;
  }>(
    `select d.recipient,
            count(*)::int as dispatches,
            coalesce(sum(d.quantity), 0)::int as pieces,
            coalesce(sum(d.amount), 0)::text as amount,
            to_char(max(d.dispatch_date), 'YYYY-MM-DD') as last_dispatch
       from dispatches d
       ${where(sql.dispatch)}
      group by d.recipient
      order by amount desc, pieces desc, d.recipient asc`,
    sql.params,
  );

  return rows.map((row) => ({
    recipient: row.recipient,
    dispatches: num(row.dispatches),
    pieces: num(row.pieces),
    amount: num(row.amount),
    lastDispatch: row.last_dispatch,
  }));
}

export async function getSalesByUser(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
): Promise<SalesByUserRow[]> {
  const db = await getDb();
  const sql = newReportSql(range);
  applyDispatchFilters(sql, filters);

  const rows = await db.query<{
    user_name: string;
    dispatches: number | string;
    pieces: number | string;
    amount: number | string;
  }>(
    `select coalesce(u.name, 'Unknown') as user_name,
            count(*)::int as dispatches,
            coalesce(sum(d.quantity), 0)::int as pieces,
            coalesce(sum(d.amount), 0)::text as amount
       from dispatches d
       left join users u on u.id = d.created_by
       ${where(sql.dispatch)}
      group by coalesce(u.name, 'Unknown')
      order by amount desc, pieces desc, user_name asc`,
    sql.params,
  );

  return rows.map((row) => ({
    userName: row.user_name,
    dispatches: num(row.dispatches),
    pieces: num(row.pieces),
    amount: num(row.amount),
  }));
}

function trendBucket(column: string, granularity: TrendGranularity): string {
  switch (granularity) {
    case "day":
      return `to_char(${column}, 'YYYY-MM-DD')`;
    case "week":
      return `to_char(date_trunc('week', ${column}), 'YYYY-MM-DD')`;
    case "month":
      return `to_char(${column}, 'YYYY-MM')`;
  }
}

/**
 * Production and sales grouped into daily, weekly or monthly buckets.
 *
 * Only buckets with at least one production run or dispatch are returned. This
 * keeps an all-time daily report usable while still showing every active day.
 */
export async function getTrendRows(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
  granularity: TrendGranularity = "month",
): Promise<TrendRow[]> {
  const db = await getDb();

  const productionSql = newReportSql(range);
  applyProductionFilters(productionSql, filters);

  const dispatchSql = newReportSql(range);
  applyDispatchFilters(dispatchSql, filters);

  const productionBucket = trendBucket("pr.production_date", granularity);
  const dispatchBucket = trendBucket("d.dispatch_date", granularity);

  const [productionRows, dispatchRows] = await Promise.all([
    db.query<{
      period: string;
      runs: number | string;
      pieces: number | string;
      material_kg: string | number;
      wastage_kg: string | number;
    }>(
      `select ${productionBucket} as period,
              count(*)::int as runs,
              coalesce(sum(pr.actual_pieces), 0)::int as pieces,
              coalesce(sum(pr.material_weight_kg), 0)::text as material_kg,
              coalesce(sum(pr.calculated_wastage_kg), 0)::text as wastage_kg
         from production_runs pr
         ${where(productionSql.production)}
        group by 1
        order by 1 asc`,
      productionSql.params,
    ),
    db.query<{
      period: string;
      dispatches: number | string;
      pieces: number | string;
      revenue: string | number;
    }>(
      `select ${dispatchBucket} as period,
              count(*)::int as dispatches,
              coalesce(sum(d.quantity), 0)::int as pieces,
              coalesce(sum(d.amount), 0)::text as revenue
         from dispatches d
         ${where(dispatchSql.dispatch)}
        group by 1
        order by 1 asc`,
      dispatchSql.params,
    ),
  ]);

  const buckets = new Map<string, TrendRow>();

  function bucket(period: string): TrendRow {
    const existing = buckets.get(period);
    if (existing) return existing;

    const created: TrendRow = {
      period,
      productionRuns: 0,
      piecesProduced: 0,
      materialKg: 0,
      wastageKg: 0,
      dispatches: 0,
      piecesDispatched: 0,
      revenue: 0,
    };
    buckets.set(period, created);
    return created;
  }

  for (const row of productionRows) {
    const entry = bucket(row.period);
    entry.productionRuns += num(row.runs);
    entry.piecesProduced += num(row.pieces);
    entry.materialKg += num(row.material_kg);
    entry.wastageKg += num(row.wastage_kg);
  }

  for (const row of dispatchRows) {
    const entry = bucket(row.period);
    entry.dispatches += num(row.dispatches);
    entry.piecesDispatched += num(row.pieces);
    entry.revenue += num(row.revenue);
  }

  return [...buckets.values()].sort((left, right) =>
    left.period.localeCompare(right.period),
  );
}

type ProductionRegisterDbRow = {
  id: number;
  production_date: string;
  product_name: string;
  micron: number;
  material_type: string;
  material_micron: number;
  material_weight_kg: string | number;
  calculated_pieces: number | string;
  actual_pieces: number | string;
  calculated_wastage_kg: string | number;
  wastage_pct: string | number;
  notes: string | null;
  created_by_name: string | null;
};

export async function getProductionRegister(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
  limit: number | null = null,
): Promise<ProductionRegisterRow[]> {
  const db = await getDb();
  const sql = newReportSql(range);
  applyProductionFilters(sql, filters);

  const rows = await db.query<ProductionRegisterDbRow>(
    `select pr.id,
            to_char(pr.production_date, 'YYYY-MM-DD') as production_date,
            pr.product_name,
            pr.micron,
            mt.name as material_type,
            pr.material_micron,
            pr.material_weight_kg::text as material_weight_kg,
            pr.calculated_pieces,
            pr.actual_pieces,
            pr.calculated_wastage_kg::text as calculated_wastage_kg,
            pr.wastage_pct::text as wastage_pct,
            pr.notes,
            u.name as created_by_name
       from production_runs pr
       join material_types mt on mt.id = pr.material_type_id
       left join users u on u.id = pr.created_by
       ${where(sql.production)}
      order by pr.production_date desc, pr.id desc${appendLimit(sql, limit)}`,
    sql.params,
  );

  return rows.map((row) => ({
    id: row.id,
    productionDate: row.production_date,
    productName: row.product_name,
    micron: num(row.micron),
    materialType: row.material_type,
    materialMicron: num(row.material_micron),
    materialKg: num(row.material_weight_kg),
    calculatedPieces: num(row.calculated_pieces),
    actualPieces: num(row.actual_pieces),
    wastageKg: num(row.calculated_wastage_kg),
    wastagePct: num(row.wastage_pct),
    notes: row.notes,
    createdByName: row.created_by_name,
  }));
}

type DispatchRegisterDbRow = {
  id: number;
  dispatch_date: string;
  recipient: string;
  product_name: string;
  micron: number;
  channel: "sale" | "wholesale";
  quantity: number | string;
  rate_per_piece: string | number | null;
  base_amount: string | number | null;
  gst_pct: string | number;
  gst_amount: string | number;
  amount: string | number | null;
  paid_amount: string | number;
  due_date: string | null;
  notes: string | null;
  created_by_name: string | null;
};

export async function getDispatchRegister(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
  limit: number | null = null,
): Promise<DispatchRegisterRow[]> {
  const db = await getDb();
  const sql = newReportSql(range);
  applyDispatchFilters(sql, filters);

  const rows = await db.query<DispatchRegisterDbRow>(
    `select d.id,
            to_char(d.dispatch_date, 'YYYY-MM-DD') as dispatch_date,
            d.recipient,
            d.product_name,
            d.micron,
            d.channel,
            d.quantity,
            d.rate_per_piece::text as rate_per_piece,
            d.base_amount::text as base_amount,
            d.gst_pct::text as gst_pct,
            d.gst_amount::text as gst_amount,
            d.amount::text as amount,
            ${DISPATCH_PAID}::text as paid_amount,
            to_char(d.due_date, 'YYYY-MM-DD') as due_date,
            d.notes,
            u.name as created_by_name
       from dispatches d
       left join users u on u.id = d.created_by
       ${where(sql.dispatch)}
      order by d.dispatch_date desc, d.id desc${appendLimit(sql, limit)}`,
    sql.params,
  );

  const today = todayISO();

  return rows.map((row) => {
    const amount = numOrNull(row.amount);
    const paidAmount = num(row.paid_amount);

    return {
      id: row.id,
      dispatchDate: row.dispatch_date,
      recipient: row.recipient,
      productName: row.product_name,
      micron: num(row.micron),
      channel: row.channel,
      quantity: num(row.quantity),
      ratePerPiece: numOrNull(row.rate_per_piece),
      baseAmount: numOrNull(row.base_amount),
      gstPct: num(row.gst_pct),
      gstAmount: num(row.gst_amount),
      amount,
      paidAmount,
      outstandingAmount: receiptBalance(amount, paidAmount),
      status: receiptStatus({
        totalAmount: amount,
        paidAmount,
        dueDate: row.due_date,
        today,
      }),
      dueDate: row.due_date,
      notes: row.notes,
      createdByName: row.created_by_name,
    };
  });
}

type PurchaseRegisterDbRow = {
  id: number;
  receipt_date: string;
  bill_no: string;
  supplier_name: string | null;
  material_type: string;
  micron: number;
  weight_kg: string | number;
  rate_per_kg: string | number | null;
  base_amount: string | number | null;
  gst_pct: string | number;
  gst_amount: string | number;
  total_amount: string | number | null;
  paid_amount: string | number;
  due_date: string | null;
  notes: string | null;
  created_by_name: string | null;
};

export async function getPurchaseRegister(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
  limit: number | null = null,
): Promise<PurchaseRegisterRow[]> {
  const db = await getDb();
  const sql = newReportSql(range);
  applyReceiptFilters(sql, filters);

  const rows = await db.query<PurchaseRegisterDbRow>(
    `select r.id,
            to_char(r.receipt_date, 'YYYY-MM-DD') as receipt_date,
            r.bill_no,
            s.name as supplier_name,
            mt.name as material_type,
            r.micron,
            r.weight_kg::text as weight_kg,
            r.rate_per_kg::text as rate_per_kg,
            r.base_amount::text as base_amount,
            r.gst_pct::text as gst_pct,
            r.gst_amount::text as gst_amount,
            r.total_amount::text as total_amount,
            ${RECEIPT_PAID}::text as paid_amount,
            to_char(r.due_date, 'YYYY-MM-DD') as due_date,
            r.notes,
            u.name as created_by_name
       from material_receipts r
       join material_types mt on mt.id = r.material_type_id
       left join suppliers s on s.id = r.supplier_id
       left join users u on u.id = r.created_by
       ${where(sql.receipt)}
      order by r.receipt_date desc, r.id desc${appendLimit(sql, limit)}`,
    sql.params,
  );

  const today = todayISO();

  return rows.map((row) => {
    const totalAmount = numOrNull(row.total_amount);
    const paidAmount = num(row.paid_amount);

    return {
      id: row.id,
      receiptDate: row.receipt_date,
      billNo: row.bill_no,
      supplierName: row.supplier_name,
      materialType: row.material_type,
      micron: num(row.micron),
      weightKg: num(row.weight_kg),
      ratePerKg: numOrNull(row.rate_per_kg),
      baseAmount: numOrNull(row.base_amount),
      gstPct: num(row.gst_pct),
      gstAmount: num(row.gst_amount),
      totalAmount,
      paidAmount,
      outstandingAmount: receiptBalance(totalAmount, paidAmount),
      status: receiptStatus({
        totalAmount,
        paidAmount,
        dueDate: row.due_date,
        today,
      }),
      dueDate: row.due_date,
      notes: row.notes,
      createdByName: row.created_by_name,
    };
  });
}

/* ------------------------------------------------------------------------- */
/* Stock reports                                                             */
/* ------------------------------------------------------------------------- */

export async function getRawMaterialStock(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
): Promise<RawMaterialStockRow[]> {
  const db = await getDb();
  const sql = newAsOfSql(range);
  applyRawMaterialFilters(sql, filters);

  const rows = await db.query<{
    material_type: string;
    micron: number;
    stock_kg: string | number;
    avg_rate_per_kg: string | number;
    value_inr: string | number;
    receipt_count: number | string;
    last_receipt: string | null;
  }>(
    `with receipt_totals as (
       select r.material_type_id,
              r.micron,
              sum(r.weight_kg) as receipt_kg,
              sum(r.weight_kg * coalesce(r.rate_per_kg, 0)) as receipt_value,
              count(*)::int as receipt_count,
              max(r.receipt_date) as last_receipt
         from material_receipts r
         ${where(sql.receipt)}
        group by r.material_type_id, r.micron
     ),
     consumed as (
       select pr.material_type_id,
              pr.material_micron as micron,
              sum(pr.material_weight_kg) as consumed_kg
         from production_runs pr
         ${where(sql.production)}
        group by pr.material_type_id, pr.material_micron
     )
     select mt.name as material_type,
            rt.micron,
            greatest(rt.receipt_kg - coalesce(c.consumed_kg, 0), 0)::text as stock_kg,
            case
              when rt.receipt_kg > 0 then (rt.receipt_value / rt.receipt_kg)::text
              else '0'
            end as avg_rate_per_kg,
            case
              when rt.receipt_kg > 0 then
                (rt.receipt_value
                  * greatest(rt.receipt_kg - coalesce(c.consumed_kg, 0), 0)
                  / rt.receipt_kg)::text
              else '0'
            end as value_inr,
            rt.receipt_count,
            to_char(rt.last_receipt, 'YYYY-MM-DD') as last_receipt
       from receipt_totals rt
       join material_types mt on mt.id = rt.material_type_id
       left join consumed c
         on c.material_type_id = rt.material_type_id
        and c.micron = rt.micron
      order by mt.name asc, rt.micron asc`,
    sql.params,
  );

  return rows.map((row) => ({
    materialType: row.material_type,
    micron: num(row.micron),
    stockKg: num(row.stock_kg),
    avgRatePerKg: num(row.avg_rate_per_kg),
    valueInr: num(row.value_inr),
    receiptCount: num(row.receipt_count),
    lastReceipt: row.last_receipt,
  }));
}

export async function getFinishedGoodsStock(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
): Promise<FinishedStockReportRow[]> {
  const db = await getDb();
  const sql = newAsOfSql(range);
  applyProductStockFilters(sql, filters);

  const outer: string[] = [];
  if (filters.productId) {
    outer.push(`p.id = ${addParam(sql, filters.productId)}`);
  }
  if (filters.micron) {
    outer.push(`pm.micron = ${addParam(sql, filters.micron)}`);
  }

  const rows = await db.query<{
    product_id: number;
    product_name: string;
    micron: number;
    weight_g: string | number;
    sale_price: string | number | null;
    low_stock_pcs: number | string;
    stock_pieces: number | string;
  }>(
    `select p.id as product_id,
            p.name as product_name,
            pm.micron,
            pm.weight_g::text as weight_g,
            pm.sale_price::text as sale_price,
            p.low_stock_pcs,
            (
              coalesce((select sum(pr.actual_pieces)
                          from production_runs pr
                         where pr.product_id = p.id
                           and pr.micron = pm.micron
                           and ${sql.production.join(" and ")}), 0)
              - coalesce((select sum(d.quantity)
                            from dispatches d
                           where d.product_id = p.id
                             and d.micron = pm.micron
                             and ${sql.dispatch.join(" and ")}), 0)
            )::int as stock_pieces
       from products p
       join product_microns pm on pm.product_id = p.id
       ${where(outer)}
      order by p.name asc, pm.micron asc`,
    sql.params,
  );

  return rows.map((row) => {
    const weightG = num(row.weight_g);
    const stockPieces = num(row.stock_pieces);
    const unitValue = numOrNull(row.sale_price) ?? 0;

    return {
      productId: row.product_id,
      productName: row.product_name,
      micron: num(row.micron),
      weightG,
      stockPieces,
      stockKg: (stockPieces * weightG) / 1000,
      unitValue,
      valueInr: stockPieces * unitValue,
      lowStockPcs: num(row.low_stock_pcs),
    };
  });
}

export async function getLowStock(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
): Promise<LowStockRow[]> {
  const stock = await getFinishedGoodsStock(range, filters);

  return stock
    .filter((row) => row.lowStockPcs > 0 && row.stockPieces < row.lowStockPcs)
    .map((row) => ({
      productName: row.productName,
      micron: row.micron,
      stockPieces: row.stockPieces,
      lowStockPcs: row.lowStockPcs,
      shortfallPieces: row.lowStockPcs - row.stockPieces,
      stockKg: row.stockKg,
    }))
    .sort(
      (left, right) =>
        right.shortfallPieces - left.shortfallPieces ||
        left.productName.localeCompare(right.productName),
    );
}

export async function getRawMaterialAging(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
): Promise<RawMaterialAgingRow[]> {
  const db = await getDb();
  const sql = newAsOfSql(range);
  applyRawMaterialFilters(sql, filters);

  const rows = await db.query<{
    material_type: string;
    micron: number;
    up_to_30_kg: string | number;
    days_31_to_60_kg: string | number;
    days_61_to_90_kg: string | number;
    over_90_kg: string | number;
    total_kg: string | number;
  }>(
    `with receipts as (
       select r.id,
              r.material_type_id,
              r.micron,
              r.receipt_date,
              r.weight_kg,
              sum(r.weight_kg) over (
                partition by r.material_type_id, r.micron
                order by r.receipt_date asc, r.id asc
              ) as cumulative_kg
         from material_receipts r
         ${where(sql.receipt)}
     ),
     consumed as (
       select pr.material_type_id,
              pr.material_micron as micron,
              sum(pr.material_weight_kg) as consumed_kg
         from production_runs pr
         ${where(sql.production)}
        group by pr.material_type_id, pr.material_micron
     ),
     allocated as (
       select rc.material_type_id,
              rc.micron,
              rc.receipt_date,
              greatest(
                rc.weight_kg - greatest(
                  coalesce(c.consumed_kg, 0) - (rc.cumulative_kg - rc.weight_kg),
                  0
                ),
                0
              ) as remaining_kg
         from receipts rc
         left join consumed c
           on c.material_type_id = rc.material_type_id
          and c.micron = rc.micron
     )
     select mt.name as material_type,
            a.micron,
            coalesce(sum(case when $1::date - a.receipt_date <= 30
                              then a.remaining_kg else 0 end), 0)::text as up_to_30_kg,
            coalesce(sum(case when $1::date - a.receipt_date between 31 and 60
                              then a.remaining_kg else 0 end), 0)::text as days_31_to_60_kg,
            coalesce(sum(case when $1::date - a.receipt_date between 61 and 90
                              then a.remaining_kg else 0 end), 0)::text as days_61_to_90_kg,
            coalesce(sum(case when $1::date - a.receipt_date > 90
                              then a.remaining_kg else 0 end), 0)::text as over_90_kg,
            coalesce(sum(a.remaining_kg), 0)::text as total_kg
       from allocated a
       join material_types mt on mt.id = a.material_type_id
      group by mt.name, a.micron
      order by mt.name asc, a.micron asc`,
    sql.params,
  );

  return rows.map((row) => ({
    materialType: row.material_type,
    micron: num(row.micron),
    upTo30Kg: num(row.up_to_30_kg),
    days31To60Kg: num(row.days_31_to_60_kg),
    days61To90Kg: num(row.days_61_to_90_kg),
    over90Kg: num(row.over_90_kg),
    totalKg: num(row.total_kg),
  }));
}

export async function getFinishedGoodsAging(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
): Promise<FinishedGoodsAgingRow[]> {
  const db = await getDb();
  const sql = newAsOfSql(range);
  applyProductStockFilters(sql, filters);

  const rows = await db.query<{
    product_name: string;
    micron: number;
    up_to_30_kg: string | number;
    days_31_to_60_kg: string | number;
    days_61_to_90_kg: string | number;
    over_90_kg: string | number;
    total_kg: string | number;
  }>(
    `with production as (
       select pr.id,
              pr.product_id,
              pr.product_name,
              pr.micron,
              pr.production_date,
              pr.actual_pieces,
              pr.piece_weight_g,
              sum(pr.actual_pieces) over (
                partition by pr.product_id, pr.micron
                order by pr.production_date asc, pr.id asc
              ) as cumulative_pieces
         from production_runs pr
         ${where(sql.production)}
     ),
     dispatched as (
       select d.product_id,
              d.micron,
              sum(d.quantity) as dispatched_pieces
         from dispatches d
         ${where(sql.dispatch)}
        group by d.product_id, d.micron
     ),
     allocated as (
       select pd.product_name,
              pd.micron,
              pd.production_date,
              pd.piece_weight_g,
              greatest(
                pd.actual_pieces - greatest(
                  coalesce(dp.dispatched_pieces, 0)
                    - (pd.cumulative_pieces - pd.actual_pieces),
                  0
                ),
                0
              ) as remaining_pieces
         from production pd
         left join dispatched dp
           on dp.product_id = pd.product_id
          and dp.micron = pd.micron
     )
     select a.product_name,
            a.micron,
            coalesce(sum(case when $1::date - a.production_date <= 30
                              then a.remaining_pieces * a.piece_weight_g / 1000
                              else 0 end), 0)::text as up_to_30_kg,
            coalesce(sum(case when $1::date - a.production_date between 31 and 60
                              then a.remaining_pieces * a.piece_weight_g / 1000
                              else 0 end), 0)::text as days_31_to_60_kg,
            coalesce(sum(case when $1::date - a.production_date between 61 and 90
                              then a.remaining_pieces * a.piece_weight_g / 1000
                              else 0 end), 0)::text as days_61_to_90_kg,
            coalesce(sum(case when $1::date - a.production_date > 90
                              then a.remaining_pieces * a.piece_weight_g / 1000
                              else 0 end), 0)::text as over_90_kg,
            coalesce(sum(a.remaining_pieces * a.piece_weight_g / 1000), 0)::text as total_kg
       from allocated a
      group by a.product_name, a.micron
      order by a.product_name asc, a.micron asc`,
    sql.params,
  );

  return rows.map((row) => ({
    productName: row.product_name,
    micron: num(row.micron),
    upTo30Kg: num(row.up_to_30_kg),
    days31To60Kg: num(row.days_31_to_60_kg),
    days61To90Kg: num(row.days_61_to_90_kg),
    over90Kg: num(row.over_90_kg),
    totalKg: num(row.total_kg),
  }));
}

/* ------------------------------------------------------------------------- */
/* Money reports                                                             */
/* ------------------------------------------------------------------------- */

export async function getSupplierPayables(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
): Promise<SupplierPayableRow[]> {
  const db = await getDb();
  const sql = newAsOfSql(range);
  const paid = receiptPaidAsOf(1);
  applyReceiptFilters(sql, filters, { asOf: range.to, paidExpression: paid });

  const rows = await db.query<{
    supplier_name: string;
    bills: number | string;
    billed: string | number;
    paid: string | number;
    outstanding: string | number;
    overdue: string | number;
    oldest_due: string | null;
  }>(
    `with bills as (
       select coalesce(s.name, 'No supplier') as supplier_name,
              coalesce(r.total_amount, 0) as total_amount,
              r.due_date,
              ${paid} as paid_amount
         from material_receipts r
         left join suppliers s on s.id = r.supplier_id
         ${where(sql.receipt)}
     ),
     open_bills as (
       select *
         from bills
        where total_amount - paid_amount > 0.005
     )
     select supplier_name,
            count(*)::int as bills,
            coalesce(sum(total_amount), 0)::text as billed,
            coalesce(sum(paid_amount), 0)::text as paid,
            coalesce(sum(total_amount - paid_amount), 0)::text as outstanding,
            coalesce(sum(case when due_date is not null and due_date < $1::date
                              then total_amount - paid_amount else 0 end), 0)::text as overdue,
            to_char(min(due_date), 'YYYY-MM-DD') as oldest_due
       from open_bills
      group by supplier_name
      order by sum(total_amount - paid_amount) desc, supplier_name asc`,
    sql.params,
  );

  return rows.map((row) => ({
    supplierName: row.supplier_name,
    bills: num(row.bills),
    billed: num(row.billed),
    paid: num(row.paid),
    outstanding: num(row.outstanding),
    overdue: num(row.overdue),
    oldestDue: row.oldest_due,
  }));
}

export async function getCustomerReceivables(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
): Promise<CustomerReceivableRow[]> {
  const db = await getDb();
  const sql = newAsOfSql(range);
  const paid = dispatchPaidAsOf(1);
  applyDispatchFilters(sql, filters, { asOf: range.to, paidExpression: paid });

  const rows = await db.query<{
    recipient: string;
    bills: number | string;
    pieces: number | string;
    billed: string | number;
    received: string | number;
    outstanding: string | number;
    overdue: string | number;
    oldest_due: string | null;
  }>(
    `with bills as (
       select d.recipient,
              d.quantity,
              coalesce(d.amount, 0) as total_amount,
              d.due_date,
              ${paid} as paid_amount
         from dispatches d
         ${where(sql.dispatch)}
     ),
     open_bills as (
       select *
         from bills
        where total_amount - paid_amount > 0.005
     )
     select recipient,
            count(*)::int as bills,
            coalesce(sum(quantity), 0)::int as pieces,
            coalesce(sum(total_amount), 0)::text as billed,
            coalesce(sum(paid_amount), 0)::text as received,
            coalesce(sum(total_amount - paid_amount), 0)::text as outstanding,
            coalesce(sum(case when due_date is not null and due_date < $1::date
                              then total_amount - paid_amount else 0 end), 0)::text as overdue,
            to_char(min(due_date), 'YYYY-MM-DD') as oldest_due
       from open_bills
      group by recipient
      order by sum(total_amount - paid_amount) desc, recipient asc`,
    sql.params,
  );

  return rows.map((row) => ({
    recipient: row.recipient,
    bills: num(row.bills),
    pieces: num(row.pieces),
    billed: num(row.billed),
    received: num(row.received),
    outstanding: num(row.outstanding),
    overdue: num(row.overdue),
    oldestDue: row.oldest_due,
  }));
}

export async function getOverdueReceivables(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
): Promise<OverdueReceivableRow[]> {
  const db = await getDb();
  const sql = newAsOfSql(range);
  const paid = dispatchPaidAsOf(1);
  applyDispatchFilters(sql, filters, { asOf: range.to, paidExpression: paid });

  const conditions = [
    ...sql.dispatch,
    "d.due_date is not null",
    "d.due_date < $1::date",
    `coalesce(d.amount, 0) - ${paid} > 0.005`,
  ];

  const rows = await db.query<{
    dispatch_date: string;
    recipient: string;
    product_name: string;
    micron: number;
    reference: string;
    due_date: string;
    days_overdue: number | string;
    total_amount: string | number;
    paid_amount: string | number;
    outstanding_amount: string | number;
  }>(
    `select to_char(d.dispatch_date, 'YYYY-MM-DD') as dispatch_date,
            d.recipient,
            d.product_name,
            d.micron,
            ('D-' || d.id)::text as reference,
            to_char(d.due_date, 'YYYY-MM-DD') as due_date,
            ($1::date - d.due_date)::int as days_overdue,
            coalesce(d.amount, 0)::text as total_amount,
            ${paid}::text as paid_amount,
            (coalesce(d.amount, 0) - ${paid})::text as outstanding_amount
       from dispatches d
       ${where(conditions)}
      order by d.due_date asc, d.id asc`,
    sql.params,
  );

  return rows.map((row) => ({
    dispatchDate: row.dispatch_date,
    recipient: row.recipient,
    productName: row.product_name,
    micron: num(row.micron),
    reference: row.reference,
    dueDate: row.due_date,
    daysOverdue: num(row.days_overdue),
    totalAmount: num(row.total_amount),
    paidAmount: num(row.paid_amount),
    outstandingAmount: num(row.outstanding_amount),
  }));
}

export async function getOverduePayables(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
): Promise<OverduePayableRow[]> {
  const db = await getDb();
  const sql = newAsOfSql(range);
  const paid = receiptPaidAsOf(1);
  applyReceiptFilters(sql, filters, { asOf: range.to, paidExpression: paid });

  const conditions = [
    ...sql.receipt,
    "r.due_date is not null",
    "r.due_date < $1::date",
    `coalesce(r.total_amount, 0) - ${paid} > 0.005`,
  ];

  const rows = await db.query<{
    receipt_date: string;
    supplier_name: string;
    bill_no: string;
    material_type: string;
    micron: number;
    due_date: string;
    days_overdue: number | string;
    total_amount: string | number;
    paid_amount: string | number;
    outstanding_amount: string | number;
  }>(
    `select to_char(r.receipt_date, 'YYYY-MM-DD') as receipt_date,
            coalesce(s.name, 'No supplier') as supplier_name,
            r.bill_no,
            mt.name as material_type,
            r.micron,
            to_char(r.due_date, 'YYYY-MM-DD') as due_date,
            ($1::date - r.due_date)::int as days_overdue,
            coalesce(r.total_amount, 0)::text as total_amount,
            ${paid}::text as paid_amount,
            (coalesce(r.total_amount, 0) - ${paid})::text as outstanding_amount
       from material_receipts r
       join material_types mt on mt.id = r.material_type_id
       left join suppliers s on s.id = r.supplier_id
       ${where(conditions)}
      order by r.due_date asc, r.id asc`,
    sql.params,
  );

  return rows.map((row) => ({
    receiptDate: row.receipt_date,
    supplierName: row.supplier_name,
    billNo: row.bill_no,
    materialType: row.material_type,
    micron: num(row.micron),
    dueDate: row.due_date,
    daysOverdue: num(row.days_overdue),
    totalAmount: num(row.total_amount),
    paidAmount: num(row.paid_amount),
    outstandingAmount: num(row.outstanding_amount),
  }));
}

export async function getGstSummary(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
): Promise<GstSummaryRow[]> {
  const db = await getDb();

  const dispatchSql = newReportSql(range);
  applyDispatchFilters(dispatchSql, filters);

  const receiptSql = newReportSql(range);
  applyReceiptFilters(receiptSql, filters);

  const [salesRows, purchaseRows] = await Promise.all([
    db.query<{
      month: string;
      taxable_sales: string | number;
      output_gst: string | number;
    }>(
      `select to_char(d.dispatch_date, 'YYYY-MM') as month,
              coalesce(sum(coalesce(d.base_amount, d.amount, 0)), 0)::text as taxable_sales,
              coalesce(sum(d.gst_amount), 0)::text as output_gst
         from dispatches d
         ${where(dispatchSql.dispatch)}
        group by 1
        order by 1 asc`,
      dispatchSql.params,
    ),
    db.query<{
      month: string;
      taxable_purchases: string | number;
      input_gst: string | number;
    }>(
      `select to_char(r.receipt_date, 'YYYY-MM') as month,
              coalesce(sum(coalesce(r.base_amount, r.total_amount, 0)), 0)::text as taxable_purchases,
              coalesce(sum(r.gst_amount), 0)::text as input_gst
         from material_receipts r
         ${where(receiptSql.receipt)}
        group by 1
        order by 1 asc`,
      receiptSql.params,
    ),
  ]);

  const months = new Map<string, GstSummaryRow>();

  function monthRow(month: string): GstSummaryRow {
    const existing = months.get(month);
    if (existing) return existing;

    const created: GstSummaryRow = {
      month,
      taxableSales: 0,
      outputGst: 0,
      taxablePurchases: 0,
      inputGst: 0,
      netGst: 0,
    };
    months.set(month, created);
    return created;
  }

  for (const row of salesRows) {
    const month = monthRow(row.month);
    month.taxableSales += num(row.taxable_sales);
    month.outputGst += num(row.output_gst);
  }

  for (const row of purchaseRows) {
    const month = monthRow(row.month);
    month.taxablePurchases += num(row.taxable_purchases);
    month.inputGst += num(row.input_gst);
  }

  return [...months.values()]
    .map((row) => ({ ...row, netGst: row.outputGst - row.inputGst }))
    .sort((left, right) => left.month.localeCompare(right.month));
}

type CostBasis = {
  overallRate: number;
  unitCostByProduct: Map<string, number>;
};

/**
 * Estimated material cost basis.
 *
 * Material costs come from the weighted-average receipt rate per material type
 * and micron. Production runs turn that into a cost per produced piece for each
 * product and micron; the overall average rate is the fallback for products
 * that do not have a production run yet.
 */
async function getCostBasis(asOf: string): Promise<CostBasis> {
  const db = await getDb();

  const [rateRows, productionRows] = await Promise.all([
    db.query<{
      material_type_id: number;
      micron: number;
      kg: string | number;
      value: string | number;
    }>(
      `select r.material_type_id,
              r.micron,
              coalesce(sum(r.weight_kg), 0)::text as kg,
              coalesce(sum(r.weight_kg * coalesce(r.rate_per_kg, 0)), 0)::text as value
         from material_receipts r
        where r.receipt_date <= $1::date
        group by r.material_type_id, r.micron`,
      [asOf],
    ),
    db.query<{
      product_id: number;
      micron: number;
      material_type_id: number;
      material_micron: number;
      material_kg: string | number;
      pieces: number | string;
    }>(
      `select pr.product_id,
              pr.micron,
              pr.material_type_id,
              pr.material_micron,
              coalesce(sum(pr.material_weight_kg), 0)::text as material_kg,
              coalesce(sum(pr.actual_pieces), 0)::int as pieces
         from production_runs pr
        where pr.production_date <= $1::date
        group by pr.product_id, pr.micron, pr.material_type_id, pr.material_micron`,
      [asOf],
    ),
  ]);

  const rateByGroup = new Map<string, number>();
  let totalKg = 0;
  let totalValue = 0;

  for (const row of rateRows) {
    const kg = num(row.kg);
    const value = num(row.value);
    totalKg += kg;
    totalValue += value;
    rateByGroup.set(`${row.material_type_id}:${row.micron}`, kg > 0 ? value / kg : 0);
  }

  const overallRate = totalKg > 0 ? totalValue / totalKg : 0;
  const costByProduct = new Map<string, { cost: number; pieces: number }>();

  for (const row of productionRows) {
    const key = `${row.product_id}:${row.micron}`;
    const rate =
      rateByGroup.get(`${row.material_type_id}:${row.material_micron}`) ?? overallRate;
    const entry = costByProduct.get(key) ?? { cost: 0, pieces: 0 };
    entry.cost += num(row.material_kg) * rate;
    entry.pieces += num(row.pieces);
    costByProduct.set(key, entry);
  }

  const unitCostByProduct = new Map<string, number>();
  for (const [key, entry] of costByProduct) {
    if (entry.pieces > 0) unitCostByProduct.set(key, entry.cost / entry.pieces);
  }

  return { overallRate, unitCostByProduct };
}

type DispatchCostDbRow = {
  month: string;
  product_id: number;
  product_name: string;
  micron: number;
  pieces: number | string;
  dispatched_kg: string | number;
  revenue: string | number;
};

async function getDispatchCostRows(
  range: DateRange,
  filters: ReportFilters,
): Promise<DispatchCostDbRow[]> {
  const db = await getDb();
  const sql = newReportSql(range);
  applyDispatchFilters(sql, filters);

  return db.query<DispatchCostDbRow>(
    `select to_char(d.dispatch_date, 'YYYY-MM') as month,
            d.product_id,
            d.product_name,
            d.micron,
            coalesce(sum(d.quantity), 0)::int as pieces,
            coalesce(sum(d.quantity * d.piece_weight_g / 1000.0), 0)::text as dispatched_kg,
            coalesce(sum(coalesce(d.base_amount, d.amount, 0)), 0)::text as revenue
       from dispatches d
       ${where(sql.dispatch)}
      group by 1, 2, 3, 4
      order by 1 asc, d.product_name asc, d.micron asc`,
    sql.params,
  );
}

function estimatedCostFor(
  row: DispatchCostDbRow,
  basis: CostBasis,
): number {
  const pieces = num(row.pieces);
  const unitCost = basis.unitCostByProduct.get(`${row.product_id}:${row.micron}`);

  if (unitCost !== undefined && unitCost > 0) {
    return pieces * unitCost;
  }

  return num(row.dispatched_kg) * basis.overallRate;
}

export async function getRevenueVsCost(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
): Promise<RevenueVsCostRow[]> {
  const basis = await getCostBasis(range.to);
  const rows = await getDispatchCostRows(range, filters);
  const months = new Map<string, { revenue: number; estimatedCost: number }>();

  for (const row of rows) {
    const entry = months.get(row.month) ?? { revenue: 0, estimatedCost: 0 };
    entry.revenue += num(row.revenue);
    entry.estimatedCost += estimatedCostFor(row, basis);
    months.set(row.month, entry);
  }

  return [...months.entries()]
    .map(([month, entry]) => {
      const grossMargin = entry.revenue - entry.estimatedCost;
      return {
        month,
        revenue: entry.revenue,
        estimatedCost: entry.estimatedCost,
        grossMargin,
        marginPct: entry.revenue > 0 ? (grossMargin / entry.revenue) * 100 : 0,
      };
    })
    .sort((left, right) => left.month.localeCompare(right.month));
}

export async function getProfitByProduct(
  range: DateRange,
  filters: ReportFilters = EMPTY_REPORT_FILTERS,
): Promise<ProfitByProductRow[]> {
  const basis = await getCostBasis(range.to);
  const rows = await getDispatchCostRows(range, filters);
  const products = new Map<
    string,
    {
      productName: string;
      micron: number;
      pieces: number;
      dispatchedKg: number;
      revenue: number;
      estimatedCost: number;
    }
  >();

  for (const row of rows) {
    const key = `${row.product_id}:${row.micron}`;
    const entry = products.get(key) ?? {
      productName: row.product_name,
      micron: num(row.micron),
      pieces: 0,
      dispatchedKg: 0,
      revenue: 0,
      estimatedCost: 0,
    };
    entry.pieces += num(row.pieces);
    entry.dispatchedKg += num(row.dispatched_kg);
    entry.revenue += num(row.revenue);
    entry.estimatedCost += estimatedCostFor(row, basis);
    products.set(key, entry);
  }

  return [...products.values()]
    .map((entry) => {
      const grossMargin = entry.revenue - entry.estimatedCost;
      return {
        productName: entry.productName,
        micron: entry.micron,
        pieces: entry.pieces,
        dispatchedKg: entry.dispatchedKg,
        revenue: entry.revenue,
        estimatedCost: entry.estimatedCost,
        grossMargin,
        marginPct: entry.revenue > 0 ? (grossMargin / entry.revenue) * 100 : 0,
      };
    })
    .sort(
      (left, right) =>
        right.revenue - left.revenue ||
        left.productName.localeCompare(right.productName) ||
        left.micron - right.micron,
    );
}

export async function listReportRecipients(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.query<{ recipient: string }>(
    `select recipient
       from dispatches
      where recipient <> ''
      group by recipient
      order by lower(recipient) asc`,
  );
  return rows.map((row) => row.recipient);
}

/** Every micron used in receipts, production or dispatches, for the filter select. */
export async function listReportMicrons(): Promise<number[]> {
  const db = await getDb();
  const rows = await db.query<{ micron: number }>(
    `select micron
       from (
         select micron from production_runs
         union
         select material_micron as micron from production_runs
         union
         select micron from dispatches
         union
         select micron from material_receipts
       ) used
      order by micron asc`,
  );
  return rows.map((row) => num(row.micron));
}

/** Readable filter descriptions used in the screen header and export metadata. */
export async function describeReportFilters(
  filters: ReportFilters,
): Promise<string[]> {
  const parts: string[] = [];
  const db = await getDb();

  if (filters.productId) {
    const rows = await db.query<{ name: string }>("select name from products where id = $1", [
      filters.productId,
    ]);
    parts.push(`Product: ${rows[0]?.name ?? `#${filters.productId}`}`);
  }

  if (filters.micron) {
    parts.push(`Micron: ${filters.micron}`);
  }

  if (filters.materialTypeId) {
    const rows = await db.query<{ name: string }>(
      "select name from material_types where id = $1",
      [filters.materialTypeId],
    );
    parts.push(`Material: ${rows[0]?.name ?? `#${filters.materialTypeId}`}`);
  }

  if (filters.recipient) {
    parts.push(`Recipient: ${filters.recipient}`);
  }

  if (filters.channel) {
    parts.push(`Channel: ${filters.channel === "sale" ? "Sale" : "Wholesale"}`);
  }

  if (filters.userId) {
    const rows = await db.query<{ name: string }>("select name from users where id = $1", [
      filters.userId,
    ]);
    parts.push(`Team member: ${rows[0]?.name ?? `#${filters.userId}`}`);
  }

  if (filters.paymentStatus) {
    parts.push(`Payment: ${RECEIPT_STATUS_LABELS[filters.paymentStatus]}`);
  }

  return parts;
}
