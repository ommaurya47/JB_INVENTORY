import { formatDate, formatINR, formatNumber } from "@/lib/format";
import type { DateRange, ReportFilters, ReportName } from "@/lib/reports";

/**
 * Shared, renderer-neutral report model.
 *
 * The reports screen, Excel workbook, CSV export and print view all read the
 * same ReportDocument. Only the presentation differs, so the totals and rows
 * can never drift between the screen and a downloaded file.
 */

export type ReportColumnKind =
  | "text"
  | "integer"
  | "number"
  | "kg"
  | "money"
  | "percent"
  | "date";

export type ReportColumn = {
  key: string;
  label: string;
  kind: ReportColumnKind;
  /** Excel column width. A sensible width is used when omitted. */
  width?: number;
  /** How the totals row treats this column. Defaults to sum for numbers. */
  total?: "sum" | "none";
  align?: "left" | "right";
};

export type ReportCell = string | number | null;

export type ReportTable = {
  key: string;
  title: string;
  description?: string;
  columns: ReportColumn[];
  rows: ReportCell[][];
  totals?: ReportCell[];
  emptyMessage?: string;
};

export type ReportDocument = {
  key: ReportName;
  title: string;
  description: string;
  /** Stable ASCII filename fragment, e.g. "sales-by-product". */
  filename: string;
  range: DateRange;
  previousRange: DateRange;
  filters: ReportFilters;
  /** Readable filter descriptions, e.g. "Product: PUNNET 500 ML". */
  filterSummary: string[];
  companyName: string;
  /** Optional company address shown under the company name. */
  companyAddress?: string;
  /** Optional public logo URL. Print and screen fall back to a monogram. */
  companyLogoUrl?: string;
  generatedBy: string;
  generatedAt: string;
  tables: ReportTable[];
};

function defaultTotalMode(kind: ReportColumnKind): "sum" | "none" {
  return kind === "integer" || kind === "number" || kind === "kg" || kind === "money"
    ? "sum"
    : "none";
}

/**
 * Builds a totals row aligned with the columns.
 *
 * Percentages should be recalculated by the report builder (for example total
 * wastage ÷ total material), so they are never summed by default. Pass
 * `overrides` keyed by column key for those cases.
 */
export function buildTotals(
  columns: ReportColumn[],
  rows: ReportCell[][],
  overrides: Record<string, ReportCell> = {},
): ReportCell[] {
  const totals = columns.map((column, index) => {
    if (Object.prototype.hasOwnProperty.call(overrides, column.key)) {
      return overrides[column.key];
    }

    const mode = column.total ?? defaultTotalMode(column.kind);
    if (mode !== "sum") return null;

    let total = 0;
    for (const row of rows) {
      const value = row[index];
      const number = typeof value === "number" ? value : Number(value);
      if (Number.isFinite(number)) total += number;
    }

    return total;
  });

  // Label the totals row in the first column when it is descriptive text.
  if (columns[0]?.kind === "text" && totals[0] === null) {
    totals[0] = "Total";
  }

  return totals;
}

export function hasTotals(table: ReportTable): boolean {
  return Boolean(table.totals?.some((value) => value !== null && value !== ""));
}

/** Safe, human-readable value used by the HTML and print views. */
export function formatReportCell(value: ReportCell, kind: ReportColumnKind): string {
  if (value === null || value === undefined || value === "") return "—";

  switch (kind) {
    case "integer":
    case "number":
      return formatNumber(value);
    case "kg":
      return `${formatNumber(value)} kg`;
    case "money":
      return formatINR(value);
    case "percent":
      return `${formatNumber(value)}%`;
    case "date": {
      // Totals rows may put a label such as "Total" in a date column.
      const text = String(value);
      return /^\d{4}-\d{2}-\d{2}$/.test(text) ? formatDate(text) : text;
    }
    default:
      return String(value);
  }
}

/** Excel custom number format for a column kind. */
export function columnNumberFormat(kind: ReportColumnKind): string | undefined {
  switch (kind) {
    case "integer":
      return "#,##0";
    case "number":
      return "#,##0.##";
    case "kg":
      return "#,##0.000";
    case "money":
      return '"₹"#,##0.00';
    case "percent":
      return '0.00"%"';
    case "date":
      return "dd-mm-yyyy";
    default:
      return undefined;
  }
}

export function columnAlignment(column: ReportColumn): "left" | "right" {
  if (column.align) return column.align;
  return column.kind === "text" ? "left" : "right";
}

export function defaultColumnWidth(column: ReportColumn): number {
  if (column.width) return column.width;

  switch (column.kind) {
    case "date":
      return 14;
    case "money":
      return 15;
    case "kg":
      return 14;
    case "percent":
      return 12;
    case "integer":
    case "number":
      return 12;
    default:
      return Math.min(Math.max(column.label.length + 4, 14), 32);
  }
}

/** Excel limits sheet names to 31 characters and forbids these symbols. */
export function safeSheetName(name: string, used: Set<string> = new Set()): string {
  const base =
    name
      .replace(/[\\/?*[\]:]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 31) || "Report";

  let candidate = base;
  let index = 2;

  while (used.has(candidate.toLowerCase())) {
    const suffix = ` (${index})`;
    candidate = `${base.slice(0, 31 - suffix.length)}${suffix}`;
    index += 1;
  }

  used.add(candidate.toLowerCase());
  return candidate;
}

/** Plain metadata rows used at the top of the Excel-friendly CSV. */
export function reportMetaRows(document: ReportDocument): string[][] {
  const rows: string[][] = [[document.companyName]];

  if (document.companyAddress) rows.push([document.companyAddress]);

  rows.push(
    [document.title],
    [`Period: ${formatDate(document.range.from)} to ${formatDate(document.range.to)}`],
  );

  if (document.filterSummary.length > 0) {
    rows.push([`Filters: ${document.filterSummary.join(" · ")}`]);
  }

  rows.push([`Generated by: ${document.generatedBy}`]);
  rows.push([`Generated at: ${document.generatedAt}`]);

  return rows;
}
