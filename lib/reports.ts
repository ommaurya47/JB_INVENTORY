import { formatDate, todayISO } from "@/lib/format";
import type { ReceiptStatus } from "@/lib/receipts";

/**
 * Pure helpers for the reports section: date-range normalisation, report
 * filters and CSV generation. Kept separate from the database queries so they
 * can be unit tested without a Postgres instance.
 */

export type DateRange = {
  from: string;
  to: string;
};

export const REPORT_NAMES = [
  "summary",
  "production",
  "material",
  "products",
  "recipients",
  "users",
  "production-register",
  "dispatch-register",
  "purchase-register",
  "raw-material-stock",
  "finished-goods-stock",
  "stock-valuation",
  "low-stock",
  "stock-aging",
  "supplier-payables",
  "customer-receivables",
  "overdue-payments",
  "gst-summary",
  "revenue-vs-cost",
  "profit",
  "comparison",
  "trends",
  "top-products",
  "top-recipients",
] as const;

export type ReportName = (typeof REPORT_NAMES)[number];

/** Reports shown together under the stock section on the screen. */
export const STOCK_REPORTS = [
  "raw-material-stock",
  "finished-goods-stock",
  "stock-valuation",
  "low-stock",
  "stock-aging",
] as const satisfies readonly ReportName[];

/** Reports shown together under the money section on the screen. */
export const MONEY_REPORTS = [
  "supplier-payables",
  "customer-receivables",
  "overdue-payments",
  "gst-summary",
  "revenue-vs-cost",
  "profit",
] as const satisfies readonly ReportName[];

/** Comparison, trend and leaderboard reports shown near the top of the screen. */
export const INSIGHT_REPORTS = [
  "comparison",
  "trends",
  "top-products",
  "top-recipients",
] as const satisfies readonly ReportName[];

export function isReportName(value: string | null | undefined): value is ReportName {
  return REPORT_NAMES.includes(value as ReportName);
}

/** Human-readable names used in the screen, print view and workbook. */
export const REPORT_LABELS: Record<ReportName, string> = {
  summary: "Summary",
  production: "Production by product",
  material: "Material consumption",
  products: "Sales by product",
  recipients: "Sales by recipient",
  users: "Sales by team member",
  "production-register": "Production register",
  "dispatch-register": "Dispatch register",
  "purchase-register": "Purchase register",
  "raw-material-stock": "Raw material stock",
  "finished-goods-stock": "Finished goods stock",
  "stock-valuation": "Stock valuation",
  "low-stock": "Low stock",
  "stock-aging": "Stock aging",
  "supplier-payables": "Supplier payables",
  "customer-receivables": "Customer receivables",
  "overdue-payments": "Overdue payments",
  "gst-summary": "GST summary",
  "revenue-vs-cost": "Revenue vs cost",
  profit: "Profit by product",
  comparison: "Period comparison",
  trends: "Trends",
  "top-products": "Top products",
  "top-recipients": "Top recipients",
};

/** Stable filenames, kept ASCII so every browser and Excel can save them. */
export const REPORT_FILENAMES: Record<ReportName, string> = {
  summary: "summary",
  production: "production",
  material: "material-consumption",
  products: "sales-by-product",
  recipients: "sales-by-recipient",
  users: "sales-by-team-member",
  "production-register": "production-register",
  "dispatch-register": "dispatch-register",
  "purchase-register": "purchase-register",
  "raw-material-stock": "raw-material-stock",
  "finished-goods-stock": "finished-goods-stock",
  "stock-valuation": "stock-valuation",
  "low-stock": "low-stock",
  "stock-aging": "stock-aging",
  "supplier-payables": "supplier-payables",
  "customer-receivables": "customer-receivables",
  "overdue-payments": "overdue-payments",
  "gst-summary": "gst-summary",
  "revenue-vs-cost": "revenue-vs-cost",
  profit: "profit-by-product",
  comparison: "period-comparison",
  trends: "trends",
  "top-products": "top-products",
  "top-recipients": "top-recipients",
};

export const REPORT_CHANNELS = ["sale", "wholesale"] as const;
export type ReportChannel = (typeof REPORT_CHANNELS)[number];

export const REPORT_PAYMENT_STATUSES = [
  "paid",
  "partial",
  "unpaid",
  "overdue",
  "not_set",
] as const;

/**
 * Cross-report filters. A filter is only applied to a report whose records
 * actually have that field; for example "material type" does not change the
 * dispatch register.
 */
export type ReportFilters = {
  productId: number | null;
  micron: number | null;
  materialTypeId: number | null;
  recipient: string | null;
  channel: ReportChannel | null;
  userId: number | null;
  paymentStatus: ReceiptStatus | null;
};

export const EMPTY_REPORT_FILTERS: ReportFilters = {
  productId: null,
  micron: null,
  materialTypeId: null,
  recipient: null,
  channel: null,
  userId: null,
  paymentStatus: null,
};

export type FilterParams = URLSearchParams | Record<string, string | string[] | undefined>;

function readParam(params: FilterParams, key: string): string | null {
  if (params instanceof URLSearchParams) {
    const value = params.get(key);
    return value && value.trim() ? value.trim() : null;
  }

  const raw = params[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function positiveInteger(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function oneOf<T extends string>(value: string | null, allowed: readonly T[]): T | null {
  return value && allowed.includes(value as T) ? (value as T) : null;
}

/** Reads filters from a URL or from Next.js searchParams. Invalid values are ignored. */
export function parseReportFilters(params: FilterParams): ReportFilters {
  const recipient = readParam(params, "recipient");

  return {
    productId: positiveInteger(readParam(params, "product")),
    micron: positiveInteger(readParam(params, "micron")),
    materialTypeId: positiveInteger(readParam(params, "material")),
    recipient: recipient ? recipient.slice(0, 120) : null,
    channel: oneOf(readParam(params, "channel"), REPORT_CHANNELS),
    userId: positiveInteger(readParam(params, "user")),
    paymentStatus: oneOf(readParam(params, "status"), REPORT_PAYMENT_STATUSES),
  };
}

export function hasReportFilters(filters: ReportFilters): boolean {
  return (
    filters.productId !== null ||
    filters.micron !== null ||
    filters.materialTypeId !== null ||
    filters.recipient !== null ||
    filters.channel !== null ||
    filters.userId !== null ||
    filters.paymentStatus !== null
  );
}

/** Adds the non-empty filters to any URLSearchParams. */
export function addReportFilterParams(
  params: URLSearchParams,
  filters: ReportFilters,
): URLSearchParams {
  if (filters.productId) params.set("product", String(filters.productId));
  if (filters.micron) params.set("micron", String(filters.micron));
  if (filters.materialTypeId) params.set("material", String(filters.materialTypeId));
  if (filters.recipient) params.set("recipient", filters.recipient);
  if (filters.channel) params.set("channel", filters.channel);
  if (filters.userId) params.set("user", String(filters.userId));
  if (filters.paymentStatus) params.set("status", filters.paymentStatus);
  return params;
}

function withRangeAndFilters(range: DateRange, filters: ReportFilters): string {
  const params = new URLSearchParams({ from: range.from, to: range.to });
  addReportFilterParams(params, filters);
  return params.toString();
}

/** Reports screen URL, preserving the date range and active filters. */
export function reportPageHref(range: DateRange, filters: ReportFilters): string {
  return `/reports?${withRangeAndFilters(range, filters)}`;
}

/** Download URL for one report or all reports, preserving filters. */
export function reportExportHref(
  report: ReportName | "all",
  format: "xlsx" | "csv" | "csv-excel",
  range: DateRange,
  filters: ReportFilters,
): string {
  const params = new URLSearchParams({
    report,
    format,
    from: range.from,
    to: range.to,
  });
  addReportFilterParams(params, filters);
  return `/reports/export?${params.toString()}`;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string | null | undefined): value is string {
  if (!value || !ISO_DATE.test(value)) return false;

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * Reads from/to from the URL, falls back to the current month and swaps a
 * reversed range instead of returning an empty report.
 */
export function normaliseDateRange(
  fromRaw: string | null | undefined,
  toRaw: string | null | undefined,
): DateRange {
  const today = todayISO();
  const monthStart = `${today.slice(0, 7)}-01`;

  let from = isIsoDate(fromRaw) ? fromRaw : monthStart;
  let to = isIsoDate(toRaw) ? toRaw : today;

  if (from > to) [from, to] = [to, from];

  return { from, to };
}

function isoToUtc(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function utcToIso(value: Date): string {
  return [
    value.getUTCFullYear(),
    String(value.getUTCMonth() + 1).padStart(2, "0"),
    String(value.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

/** Whole days between two ISO dates, inclusive of both endpoints. */
export function daysInclusive(from: string, to: string): number {
  const start = isoToUtc(from).getTime();
  const end = isoToUtc(to).getTime();
  return Math.round((end - start) / 86_400_000) + 1;
}

export function addDaysISO(value: string, days: number): string {
  const date = isoToUtc(value);
  date.setUTCDate(date.getUTCDate() + days);
  return utcToIso(date);
}

function isFullCalendarMonth(from: string, to: string): boolean {
  const start = isoToUtc(from);
  const end = isoToUtc(to);

  return (
    start.getUTCDate() === 1 &&
    start.getUTCFullYear() === end.getUTCFullYear() &&
    start.getUTCMonth() === end.getUTCMonth() &&
    end.getUTCDate() ===
      new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate()
  );
}

/**
 * The comparison period used by "vs previous period".
 *
 * A whole calendar month compares with the previous calendar month. Any other
 * range compares with an equally long range that ends the day before `from`.
 */
export function previousRange(range: DateRange): DateRange {
  if (isFullCalendarMonth(range.from, range.to)) {
    const start = isoToUtc(range.from);
    const previousStart = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - 1, 1));
    const previousEnd = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 0));

    return { from: utcToIso(previousStart), to: utcToIso(previousEnd) };
  }

  const length = daysInclusive(range.from, range.to);
  const to = addDaysISO(range.from, -1);
  const from = addDaysISO(to, -(length - 1));

  return { from, to };
}

/** ISO date `days` before today, used by the quick range buttons. */
export function daysAgoISO(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** Turns a database `YYYY-MM` month into a readable `Nov 2026` label. */
export function formatMonthLabel(value: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return value;

  const month = Number(match[2]);
  if (month < 1 || month > 12) return value;

  return `${MONTH_LABELS[month - 1]} ${match[1]}`;
}

export const TREND_GRANULARITIES = ["day", "week", "month"] as const;
export type TrendGranularity = (typeof TREND_GRANULARITIES)[number];

/** Readable period label for a trend row, e.g. "Week of 03 Nov 2026". */
export function formatTrendPeriod(
  period: string,
  granularity: TrendGranularity,
): string {
  if (granularity === "month") return formatMonthLabel(period);
  if (granularity === "week") return `Week of ${formatDate(period)}`;

  return formatDate(period);
}

/**
 * Percentage change from the previous period.
 *
 * Returns null when the previous value is zero, because a percentage change
 * from nothing is undefined rather than infinite. The screen and exports show
 * a dash in that case.
 */
export function percentChange(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) {
    return null;
  }

  return ((current - previous) / Math.abs(previous)) * 100;
}

/** Serialises active filters for storage on a saved report preset. */
export function reportFiltersQuery(filters: ReportFilters): string {
  return addReportFilterParams(new URLSearchParams(), filters).toString();
}

/** Reads filters stored on a saved report preset. Invalid data is ignored. */
export function parseStoredReportFilters(value: string | null | undefined): ReportFilters {
  if (!value) return EMPTY_REPORT_FILTERS;

  try {
    return parseReportFilters(new URLSearchParams(value));
  } catch {
    return EMPTY_REPORT_FILTERS;
  }
}

/** Print / Save-as-PDF URL for one report or all reports. */
export function reportPrintHref(
  report: ReportName | "all",
  range: DateRange,
  filters: ReportFilters,
): string {
  const params = new URLSearchParams({ report, from: range.from, to: range.to });
  addReportFilterParams(params, filters);
  return `/reports/print?${params.toString()}`;
}

export type CsvValue = string | number | null | undefined;

function csvCell(value: CsvValue): string {
  let text = value === null || value === undefined ? "" : String(value);

  // Avoid spreadsheet formula injection from user-entered text such as names
  // beginning with "=" or "+". Plain numbers (including negatives) are left
  // alone so totals stay numeric.
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }

  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }

  return text;
}

export type CsvOptions = {
  /** Optional totals row appended after the data. */
  totals?: CsvValue[];
};

/** Encodes one CSV row, including quoting and formula-injection protection. */
export function toCsvLine(values: CsvValue[]): string {
  return values.map(csvCell).join(",");
}

/** Builds RFC 4180-style CSV with CRLF line endings. */
export function toCsv(columns: string[], rows: CsvValue[][], options: CsvOptions = {}): string {
  const allRows = options.totals ? [columns, ...rows, options.totals] : [columns, ...rows];
  const lines = allRows.map(toCsvLine);
  return `${lines.join("\r\n")}\r\n`;
}

export type ExcelCsvOptions = CsvOptions & {
  /** Plain rows shown above the header, such as company and period. */
  meta?: CsvValue[][];
};

/**
 * Excel-friendly CSV.
 *
 * The literal `sep=,` line tells Excel which delimiter to use, which fixes the
 * "everything in one column" behaviour on PCs with a different list separator.
 * It must stay unquoted, so it is handled separately from the data rows.
 */
export function toExcelCsv(
  columns: string[],
  rows: CsvValue[][],
  options: ExcelCsvOptions = {},
): string {
  const lines = ["sep=,"];

  for (const row of options.meta ?? []) {
    lines.push(toCsvLine(row));
  }

  lines.push("");
  lines.push(toCsvLine(columns));

  for (const row of rows) {
    lines.push(toCsvLine(row));
  }

  if (options.totals) {
    lines.push(toCsvLine(options.totals));
  }

  return `${lines.join("\r\n")}\r\n`;
}
