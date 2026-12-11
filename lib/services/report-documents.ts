import type { DateRange, ReportFilters, ReportName } from "@/lib/reports";
import {
  EMPTY_REPORT_FILTERS,
  formatMonthLabel,
  formatTrendPeriod,
  percentChange,
  previousRange as calculatePreviousRange,
  REPORT_FILENAMES,
  REPORT_LABELS,
  REPORT_NAMES,
  TREND_GRANULARITIES,
  type TrendGranularity,
} from "@/lib/reports";
import { formatDate } from "@/lib/format";
import {
  buildTotals,
  type ReportCell,
  type ReportColumn,
  type ReportDocument,
  type ReportTable,
} from "@/lib/report-model";
import { RECEIPT_STATUS_LABELS } from "@/lib/receipts";
import {
  getCustomerReceivables,
  getDispatchRegister,
  getFinishedGoodsAging,
  getFinishedGoodsStock,
  getGstSummary,
  getLowStock,
  getMaterialConsumption,
  getOverduePayables,
  getOverdueReceivables,
  getProductionByProduct,
  getProductionRegister,
  getProfitByProduct,
  getPurchaseRegister,
  getRawMaterialAging,
  getRawMaterialStock,
  getReportSummary,
  getRevenueVsCost,
  getSalesByProduct,
  getSalesByRecipient,
  getSalesByUser,
  getSupplierPayables,
  getTrendRows,
} from "@/lib/services/reports";

/**
 * Builds every report into the shared ReportDocument model.
 *
 * Keeping every report here means the screen, Excel workbook, CSV file and
 * print view always show the same rows, totals, filters and period.
 */

export type ReportContext = {
  range: DateRange;
  filters?: ReportFilters;
  filterSummary?: string[];
  /** Screen limit for detail registers. Exports leave this empty for all rows. */
  rowLimit?: number | null;
  companyName: string;
  companyAddress?: string;
  companyLogoUrl?: string;
  generatedBy: string;
  generatedAt: string;
};

function documentFor(
  key: ReportName,
  context: ReportContext,
  title: string,
  description: string,
): Omit<ReportDocument, "tables"> {
  return {
    key,
    title,
    description,
    filename: REPORT_FILENAMES[key],
    range: context.range,
    previousRange: calculatePreviousRange(context.range),
    filters: context.filters ?? EMPTY_REPORT_FILTERS,
    filterSummary: context.filterSummary ?? [],
    companyName: context.companyName,
    companyAddress: context.companyAddress,
    companyLogoUrl: context.companyLogoUrl,
    generatedBy: context.generatedBy,
    generatedAt: context.generatedAt,
  };
}

function table(
  key: string,
  title: string,
  description: string,
  columns: ReportColumn[],
  rows: ReportCell[][],
  totals: ReportCell[],
  emptyMessage: string,
): ReportTable {
  return { key, title, description, columns, rows, totals, emptyMessage };
}

function registerDescription(rowCount: number, rowLimit: number | null | undefined): string {
  if (rowLimit && rowCount >= rowLimit) {
    return `Showing the latest ${rowLimit} matching rows. Exports include every matching row.`;
  }

  return `Every matching row in the selected period (${rowCount}).`;
}

function statusLabel(status: keyof typeof RECEIPT_STATUS_LABELS): string {
  return RECEIPT_STATUS_LABELS[status];
}

async function buildSummary(context: ReportContext): Promise<ReportDocument> {
  const summary = await getReportSummary(context.range, context.filters);

  const rows: ReportCell[][] = [
    ["Production runs", summary.productionRuns],
    ["Pieces produced", summary.piecesProduced],
    ["Pieces calculated", summary.calculatedPieces],
    ["Material consumed (kg)", summary.materialConsumedKg],
    ["Total wastage (kg)", summary.wastageKg],
    ["Average wastage (%)", summary.avgWastagePct],
    ["Dispatches", summary.dispatches],
    ["Pieces dispatched", summary.piecesDispatched],
    ["Sale pieces", summary.salePieces],
    ["Wholesale pieces", summary.wholesalePieces],
    ["Revenue incl. GST (INR)", summary.revenue],
    ["Sale revenue incl. GST (INR)", summary.saleRevenue],
    ["Wholesale revenue incl. GST (INR)", summary.wholesaleRevenue],
  ];

  return {
    ...documentFor(
      "summary",
      context,
      REPORT_LABELS.summary,
      "Headline production and sales figures for the selected period.",
    ),
    tables: [
      {
        key: "summary",
        title: "Key figures",
        description: "Totals from production and dispatch records in this period.",
        columns: [
          { key: "metric", label: "Metric", kind: "text", width: 32 },
          { key: "value", label: "Value", kind: "number", width: 18, total: "none" },
        ],
        rows,
        emptyMessage: "No records in this range.",
      },
    ],
  };
}

async function buildProduction(context: ReportContext): Promise<ReportDocument> {
  const rows = await getProductionByProduct(context.range, context.filters);

  const columns: ReportColumn[] = [
    { key: "product", label: "Product", kind: "text", width: 28 },
    { key: "micron", label: "Micron", kind: "integer", width: 10, total: "none" },
    { key: "runs", label: "Runs", kind: "integer", width: 10 },
    { key: "materialKg", label: "Material kg", kind: "kg", width: 14 },
    { key: "calculatedPieces", label: "Calculated pieces", kind: "integer", width: 16 },
    { key: "actualPieces", label: "Actual pieces", kind: "integer", width: 14 },
    { key: "wastageKg", label: "Wastage kg", kind: "kg", width: 13 },
    { key: "avgWastagePct", label: "Avg wastage %", kind: "percent", width: 14, total: "none" },
  ];

  const data = rows.map<ReportCell[]>((row) => [
    row.productName,
    row.micron,
    row.runs,
    row.materialKg,
    row.calculatedPieces,
    row.actualPieces,
    row.wastageKg,
    row.avgWastagePct,
  ]);

  const materialKg = rows.reduce((sum, row) => sum + row.materialKg, 0);
  const wastageKg = rows.reduce((sum, row) => sum + row.wastageKg, 0);

  const totals = buildTotals(columns, data, {
    avgWastagePct: materialKg > 0 ? (wastageKg / materialKg) * 100 : 0,
  });

  return {
    ...documentFor(
      "production",
      context,
      REPORT_LABELS.production,
      "Material used, pieces produced and wastage by product and micron.",
    ),
    tables: [
      table(
        "production",
        "Production by product",
        "Actual pieces are what finished stock received.",
        columns,
        data,
        totals,
        "No production in this range.",
      ),
    ],
  };
}

async function buildMaterial(context: ReportContext): Promise<ReportDocument> {
  const rows = await getMaterialConsumption(context.range, context.filters);

  const columns: ReportColumn[] = [
    { key: "materialType", label: "Material type", kind: "text", width: 22 },
    { key: "micron", label: "Micron", kind: "integer", width: 10, total: "none" },
    { key: "runs", label: "Runs", kind: "integer", width: 10 },
    { key: "kg", label: "Consumed kg", kind: "kg", width: 15 },
    { key: "sharePct", label: "Share of material %", kind: "percent", width: 18, total: "none" },
  ];

  const data = rows.map<ReportCell[]>((row) => [
    row.materialType,
    row.micron,
    row.runs,
    row.kg,
    row.sharePct,
  ]);

  const totalKg = rows.reduce((sum, row) => sum + row.kg, 0);
  const totals = buildTotals(columns, data, { sharePct: totalKg > 0 ? 100 : 0 });

  return {
    ...documentFor(
      "material",
      context,
      REPORT_LABELS.material,
      "Raw material consumed by production, grouped by type and micron.",
    ),
    tables: [
      table(
        "material",
        "Material consumption",
        "Raw material used by production in the selected period.",
        columns,
        data,
        totals,
        "No material consumed in this range.",
      ),
    ],
  };
}

async function buildProducts(context: ReportContext): Promise<ReportDocument> {
  const rows = await getSalesByProduct(context.range, context.filters);

  const columns: ReportColumn[] = [
    { key: "product", label: "Product", kind: "text", width: 28 },
    { key: "micron", label: "Micron", kind: "integer", width: 10, total: "none" },
    { key: "dispatches", label: "Dispatches", kind: "integer", width: 12 },
    { key: "pieces", label: "Pieces", kind: "integer", width: 12 },
    { key: "salePieces", label: "Sale pieces", kind: "integer", width: 13 },
    { key: "wholesalePieces", label: "Wholesale pieces", kind: "integer", width: 16 },
    { key: "amount", label: "Amount INR", kind: "money", width: 16 },
  ];

  const data = rows.map<ReportCell[]>((row) => [
    row.productName,
    row.micron,
    row.dispatches,
    row.pieces,
    row.salePieces,
    row.wholesalePieces,
    row.amount,
  ]);

  return {
    ...documentFor(
      "products",
      context,
      REPORT_LABELS.products,
      "Dispatched pieces and value per product and micron.",
    ),
    tables: [
      table(
        "products",
        "Sold by product",
        "Sale and wholesale dispatches in the selected period.",
        columns,
        data,
        buildTotals(columns, data),
        "No dispatches in this range.",
      ),
    ],
  };
}

async function buildRecipients(context: ReportContext): Promise<ReportDocument> {
  const rows = await getSalesByRecipient(context.range, context.filters);

  const columns: ReportColumn[] = [
    { key: "recipient", label: "Recipient", kind: "text", width: 28 },
    { key: "dispatches", label: "Dispatches", kind: "integer", width: 12 },
    { key: "pieces", label: "Pieces", kind: "integer", width: 12 },
    { key: "amount", label: "Amount INR", kind: "money", width: 16 },
    { key: "lastDispatch", label: "Last dispatch", kind: "date", width: 15 },
  ];

  const data = rows.map<ReportCell[]>((row) => [
    row.recipient,
    row.dispatches,
    row.pieces,
    row.amount,
    row.lastDispatch,
  ]);

  return {
    ...documentFor(
      "recipients",
      context,
      REPORT_LABELS.recipients,
      "Who bought the most in this range.",
    ),
    tables: [
      table(
        "recipients",
        "Sold by recipient",
        "Recipients ranked by sales value.",
        columns,
        data,
        buildTotals(columns, data),
        "No recipients in this range.",
      ),
    ],
  };
}

async function buildUsers(context: ReportContext): Promise<ReportDocument> {
  const rows = await getSalesByUser(context.range, context.filters);

  const columns: ReportColumn[] = [
    { key: "userName", label: "Team member", kind: "text", width: 26 },
    { key: "dispatches", label: "Dispatches", kind: "integer", width: 12 },
    { key: "pieces", label: "Pieces", kind: "integer", width: 12 },
    { key: "amount", label: "Amount INR", kind: "money", width: 16 },
  ];

  const data = rows.map<ReportCell[]>((row) => [
    row.userName,
    row.dispatches,
    row.pieces,
    row.amount,
  ]);

  return {
    ...documentFor(
      "users",
      context,
      REPORT_LABELS.users,
      "Dispatches recorded by each login.",
    ),
    tables: [
      table(
        "users",
        "Sold by team member",
        "Sales recorded by each team account.",
        columns,
        data,
        buildTotals(columns, data),
        "No team activity in this range.",
      ),
    ],
  };
}

async function buildProductionRegister(context: ReportContext): Promise<ReportDocument> {
  const rows = await getProductionRegister(context.range, context.filters, context.rowLimit);

  const columns: ReportColumn[] = [
    { key: "date", label: "Date", kind: "date", width: 13 },
    { key: "product", label: "Product", kind: "text", width: 28 },
    { key: "micron", label: "Micron", kind: "integer", width: 9, total: "none" },
    { key: "material", label: "Material", kind: "text", width: 16 },
    { key: "materialMicron", label: "Material micron", kind: "integer", width: 14, total: "none" },
    { key: "materialKg", label: "Material kg", kind: "kg", width: 14 },
    { key: "calculatedPieces", label: "Calculated pieces", kind: "integer", width: 16 },
    { key: "actualPieces", label: "Actual pieces", kind: "integer", width: 13 },
    { key: "wastageKg", label: "Wastage kg", kind: "kg", width: 13 },
    { key: "wastagePct", label: "Wastage %", kind: "percent", width: 12, total: "none" },
    { key: "teamMember", label: "Team member", kind: "text", width: 20 },
    { key: "notes", label: "Notes", kind: "text", width: 30 },
  ];

  const data = rows.map<ReportCell[]>((row) => [
    row.productionDate,
    row.productName,
    row.micron,
    row.materialType,
    row.materialMicron,
    row.materialKg,
    row.calculatedPieces,
    row.actualPieces,
    row.wastageKg,
    row.wastagePct,
    row.createdByName,
    row.notes,
  ]);

  const materialKg = rows.reduce((sum, row) => sum + row.materialKg, 0);
  const wastageKg = rows.reduce((sum, row) => sum + row.wastageKg, 0);

  const totals = buildTotals(columns, data, {
    date: "Total",
    wastagePct: materialKg > 0 ? (wastageKg / materialKg) * 100 : 0,
  });

  return {
    ...documentFor(
      "production-register",
      context,
      REPORT_LABELS["production-register"],
      "Every production run with its material, output, wastage and team member.",
    ),
    tables: [
      table(
        "production-register",
        "Production register",
        registerDescription(rows.length, context.rowLimit),
        columns,
        data,
        totals,
        "No production runs match this period and filters.",
      ),
    ],
  };
}

async function buildDispatchRegister(context: ReportContext): Promise<ReportDocument> {
  const rows = await getDispatchRegister(context.range, context.filters, context.rowLimit);

  const columns: ReportColumn[] = [
    { key: "date", label: "Date", kind: "date", width: 13 },
    { key: "recipient", label: "Recipient", kind: "text", width: 24 },
    { key: "product", label: "Product", kind: "text", width: 24 },
    { key: "micron", label: "Micron", kind: "integer", width: 9, total: "none" },
    { key: "channel", label: "Channel", kind: "text", width: 10 },
    { key: "pieces", label: "Pieces", kind: "integer", width: 10 },
    { key: "rate", label: "Rate / pc", kind: "money", width: 12, total: "none" },
    { key: "base", label: "Base INR", kind: "money", width: 14 },
    { key: "gstPct", label: "GST %", kind: "percent", width: 9, total: "none" },
    { key: "gst", label: "GST INR", kind: "money", width: 12 },
    { key: "total", label: "Total INR", kind: "money", width: 14 },
    { key: "paid", label: "Paid INR", kind: "money", width: 13 },
    { key: "outstanding", label: "Outstanding INR", kind: "money", width: 15 },
    { key: "status", label: "Payment status", kind: "text", width: 15 },
    { key: "due", label: "Due date", kind: "date", width: 12 },
    { key: "teamMember", label: "Team member", kind: "text", width: 18 },
    { key: "notes", label: "Notes", kind: "text", width: 28 },
  ];

  const data = rows.map<ReportCell[]>((row) => [
    row.dispatchDate,
    row.recipient,
    row.productName,
    row.micron,
    row.channel === "sale" ? "Sale" : "Wholesale",
    row.quantity,
    row.ratePerPiece,
    row.baseAmount,
    row.gstPct,
    row.gstAmount,
    row.amount,
    row.paidAmount,
    row.outstandingAmount,
    statusLabel(row.status),
    row.dueDate,
    row.createdByName,
    row.notes,
  ]);

  return {
    ...documentFor(
      "dispatch-register",
      context,
      REPORT_LABELS["dispatch-register"],
      "Every dispatch with recipient, invoice, GST and payment details.",
    ),
    tables: [
      table(
        "dispatch-register",
        "Dispatch register",
        registerDescription(rows.length, context.rowLimit),
        columns,
        data,
        buildTotals(columns, data, { date: "Total" }),
        "No dispatches match this period and filters.",
      ),
    ],
  };
}

async function buildPurchaseRegister(context: ReportContext): Promise<ReportDocument> {
  const rows = await getPurchaseRegister(context.range, context.filters, context.rowLimit);

  const columns: ReportColumn[] = [
    { key: "date", label: "Date", kind: "date", width: 13 },
    { key: "billNo", label: "Bill no", kind: "text", width: 14 },
    { key: "supplier", label: "Supplier", kind: "text", width: 22 },
    { key: "material", label: "Material", kind: "text", width: 14 },
    { key: "micron", label: "Micron", kind: "integer", width: 9, total: "none" },
    { key: "weightKg", label: "Weight kg", kind: "kg", width: 13 },
    { key: "rate", label: "Rate / kg", kind: "money", width: 12, total: "none" },
    { key: "base", label: "Base INR", kind: "money", width: 14 },
    { key: "gstPct", label: "GST %", kind: "percent", width: 9, total: "none" },
    { key: "gst", label: "GST INR", kind: "money", width: 12 },
    { key: "total", label: "Total INR", kind: "money", width: 14 },
    { key: "paid", label: "Paid INR", kind: "money", width: 13 },
    { key: "outstanding", label: "Outstanding INR", kind: "money", width: 15 },
    { key: "status", label: "Payment status", kind: "text", width: 15 },
    { key: "due", label: "Due date", kind: "date", width: 12 },
    { key: "teamMember", label: "Team member", kind: "text", width: 18 },
    { key: "notes", label: "Notes", kind: "text", width: 28 },
  ];

  const data = rows.map<ReportCell[]>((row) => [
    row.receiptDate,
    row.billNo,
    row.supplierName,
    row.materialType,
    row.micron,
    row.weightKg,
    row.ratePerKg,
    row.baseAmount,
    row.gstPct,
    row.gstAmount,
    row.totalAmount,
    row.paidAmount,
    row.outstandingAmount,
    statusLabel(row.status),
    row.dueDate,
    row.createdByName,
    row.notes,
  ]);

  return {
    ...documentFor(
      "purchase-register",
      context,
      REPORT_LABELS["purchase-register"],
      "Every material purchase with supplier, GST and payment details.",
    ),
    tables: [
      table(
        "purchase-register",
        "Purchase register",
        registerDescription(rows.length, context.rowLimit),
        columns,
        data,
        buildTotals(columns, data, { date: "Total" }),
        "No purchases match this period and filters.",
      ),
    ],
  };
}

async function buildRawMaterialStock(context: ReportContext): Promise<ReportDocument> {
  const rows = await getRawMaterialStock(context.range, context.filters);

  const columns: ReportColumn[] = [
    { key: "material", label: "Material type", kind: "text", width: 22 },
    { key: "micron", label: "Micron", kind: "integer", width: 10, total: "none" },
    { key: "stockKg", label: "Stock kg", kind: "kg", width: 14 },
    { key: "avgRate", label: "Avg rate / kg", kind: "money", width: 14, total: "none" },
    { key: "value", label: "Stock value INR", kind: "money", width: 17 },
    { key: "receipts", label: "Receipts", kind: "integer", width: 10 },
    { key: "lastReceipt", label: "Last receipt", kind: "date", width: 14 },
  ];

  const data = rows.map<ReportCell[]>((row) => [
    row.materialType,
    row.micron,
    row.stockKg,
    row.avgRatePerKg,
    row.valueInr,
    row.receiptCount,
    row.lastReceipt,
  ]);

  return {
    ...documentFor(
      "raw-material-stock",
      context,
      REPORT_LABELS["raw-material-stock"],
      `Raw material remaining as at ${formatDate(context.range.to)}. Stock is receipts minus production consumption.`,
    ),
    tables: [
      table(
        "raw-material-stock",
        "Raw material stock",
        "Valued at the weighted-average purchase rate for each material and micron.",
        columns,
        data,
        buildTotals(columns, data),
        "No raw material stock matches this period and filters.",
      ),
    ],
  };
}

async function buildFinishedGoodsStock(context: ReportContext): Promise<ReportDocument> {
  const rows = await getFinishedGoodsStock(context.range, context.filters);

  const columns: ReportColumn[] = [
    { key: "product", label: "Product", kind: "text", width: 28 },
    { key: "micron", label: "Micron", kind: "integer", width: 10, total: "none" },
    { key: "weightG", label: "Piece weight g", kind: "number", width: 14, total: "none" },
    { key: "stockPieces", label: "Stock pieces", kind: "integer", width: 13 },
    { key: "stockKg", label: "Stock kg", kind: "kg", width: 14 },
    { key: "unitValue", label: "Unit value INR", kind: "money", width: 14, total: "none" },
    { key: "value", label: "Stock value INR", kind: "money", width: 17 },
    { key: "lowStock", label: "Low stock pcs", kind: "integer", width: 14, total: "none" },
  ];

  const data = rows.map<ReportCell[]>((row) => [
    row.productName,
    row.micron,
    row.weightG,
    row.stockPieces,
    row.stockKg,
    row.unitValue,
    row.valueInr,
    row.lowStockPcs,
  ]);

  return {
    ...documentFor(
      "finished-goods-stock",
      context,
      REPORT_LABELS["finished-goods-stock"],
      `Finished goods remaining as at ${formatDate(context.range.to)}. Stock is pieces produced minus pieces dispatched.`,
    ),
    tables: [
      table(
        "finished-goods-stock",
        "Finished goods stock",
        "Valued at the product's current sale price.",
        columns,
        data,
        buildTotals(columns, data),
        "No finished goods stock matches this period and filters.",
      ),
    ],
  };
}

async function buildStockValuation(context: ReportContext): Promise<ReportDocument> {
  const [rawRows, finishedRows] = await Promise.all([
    getRawMaterialStock(context.range, context.filters),
    getFinishedGoodsStock(context.range, context.filters),
  ]);

  const rawColumns: ReportColumn[] = [
    { key: "material", label: "Material type", kind: "text", width: 22 },
    { key: "micron", label: "Micron", kind: "integer", width: 10, total: "none" },
    { key: "stockKg", label: "Stock kg", kind: "kg", width: 14 },
    { key: "avgRate", label: "Avg rate / kg", kind: "money", width: 14, total: "none" },
    { key: "value", label: "Stock value INR", kind: "money", width: 17 },
  ];

  const rawData = rawRows.map<ReportCell[]>((row) => [
    row.materialType,
    row.micron,
    row.stockKg,
    row.avgRatePerKg,
    row.valueInr,
  ]);

  const finishedColumns: ReportColumn[] = [
    { key: "product", label: "Product", kind: "text", width: 28 },
    { key: "micron", label: "Micron", kind: "integer", width: 10, total: "none" },
    { key: "stockPieces", label: "Stock pieces", kind: "integer", width: 13 },
    { key: "stockKg", label: "Stock kg", kind: "kg", width: 14 },
    { key: "unitValue", label: "Unit value INR", kind: "money", width: 14, total: "none" },
    { key: "value", label: "Stock value INR", kind: "money", width: 17 },
  ];

  const finishedData = finishedRows.map<ReportCell[]>((row) => [
    row.productName,
    row.micron,
    row.stockPieces,
    row.stockKg,
    row.unitValue,
    row.valueInr,
  ]);

  return {
    ...documentFor(
      "stock-valuation",
      context,
      REPORT_LABELS["stock-valuation"],
      `Closing stock value as at ${formatDate(context.range.to)}. Raw material uses purchase cost; finished goods use sale price.`,
    ),
    tables: [
      table(
        "stock-valuation-raw",
        "Raw material valuation",
        "Remaining raw material at weighted-average purchase cost.",
        rawColumns,
        rawData,
        buildTotals(rawColumns, rawData),
        "No raw material stock in this period.",
      ),
      table(
        "stock-valuation-finished",
        "Finished goods valuation",
        "Remaining finished goods at current sale price.",
        finishedColumns,
        finishedData,
        buildTotals(finishedColumns, finishedData),
        "No finished goods stock in this period.",
      ),
    ],
  };
}

async function buildLowStock(context: ReportContext): Promise<ReportDocument> {
  const rows = await getLowStock(context.range, context.filters);

  const columns: ReportColumn[] = [
    { key: "product", label: "Product", kind: "text", width: 28 },
    { key: "micron", label: "Micron", kind: "integer", width: 10, total: "none" },
    { key: "stockPieces", label: "Stock pieces", kind: "integer", width: 13 },
    { key: "lowStockPcs", label: "Low stock pcs", kind: "integer", width: 14 },
    { key: "shortfall", label: "Shortfall pieces", kind: "integer", width: 15 },
    { key: "stockKg", label: "Stock kg", kind: "kg", width: 14 },
  ];

  const data = rows.map<ReportCell[]>((row) => [
    row.productName,
    row.micron,
    row.stockPieces,
    row.lowStockPcs,
    row.shortfallPieces,
    row.stockKg,
  ]);

  return {
    ...documentFor(
      "low-stock",
      context,
      REPORT_LABELS["low-stock"],
      `Finished goods below their low-stock threshold as at ${formatDate(context.range.to)}.`,
    ),
    tables: [
      table(
        "low-stock",
        "Low stock",
        "Products where the remaining pieces are below the configured threshold.",
        columns,
        data,
        buildTotals(columns, data),
        "Every product is above its low-stock threshold.",
      ),
    ],
  };
}

async function buildStockAging(context: ReportContext): Promise<ReportDocument> {
  const [rawRows, finishedRows] = await Promise.all([
    getRawMaterialAging(context.range, context.filters),
    getFinishedGoodsAging(context.range, context.filters),
  ]);

  const rawColumns: ReportColumn[] = [
    { key: "material", label: "Material type", kind: "text", width: 22 },
    { key: "micron", label: "Micron", kind: "integer", width: 10, total: "none" },
    { key: "upTo30", label: "0–30 days kg", kind: "kg", width: 13 },
    { key: "days31To60", label: "31–60 days kg", kind: "kg", width: 14 },
    { key: "days61To90", label: "61–90 days kg", kind: "kg", width: 14 },
    { key: "over90", label: "Over 90 days kg", kind: "kg", width: 15 },
    { key: "total", label: "Total kg", kind: "kg", width: 13 },
  ];

  const rawData = rawRows.map<ReportCell[]>((row) => [
    row.materialType,
    row.micron,
    row.upTo30Kg,
    row.days31To60Kg,
    row.days61To90Kg,
    row.over90Kg,
    row.totalKg,
  ]);

  const finishedColumns: ReportColumn[] = [
    { key: "product", label: "Product", kind: "text", width: 28 },
    { key: "micron", label: "Micron", kind: "integer", width: 10, total: "none" },
    { key: "upTo30", label: "0–30 days kg", kind: "kg", width: 13 },
    { key: "days31To60", label: "31–60 days kg", kind: "kg", width: 14 },
    { key: "days61To90", label: "61–90 days kg", kind: "kg", width: 14 },
    { key: "over90", label: "Over 90 days kg", kind: "kg", width: 15 },
    { key: "total", label: "Total kg", kind: "kg", width: 13 },
  ];

  const finishedData = finishedRows.map<ReportCell[]>((row) => [
    row.productName,
    row.micron,
    row.upTo30Kg,
    row.days31To60Kg,
    row.days61To90Kg,
    row.over90Kg,
    row.totalKg,
  ]);

  return {
    ...documentFor(
      "stock-aging",
      context,
      REPORT_LABELS["stock-aging"],
      `Stock age as at ${formatDate(context.range.to)}, assuming oldest stock is consumed first (FIFO).`,
    ),
    tables: [
      table(
        "stock-aging-raw",
        "Raw material aging",
        "Remaining receipts allocated to age buckets using FIFO consumption.",
        rawColumns,
        rawData,
        buildTotals(rawColumns, rawData),
        "No raw material stock in this period.",
      ),
      table(
        "stock-aging-finished",
        "Finished goods aging",
        "Remaining production batches allocated to age buckets using FIFO dispatch.",
        finishedColumns,
        finishedData,
        buildTotals(finishedColumns, finishedData),
        "No finished goods stock in this period.",
      ),
    ],
  };
}

async function buildSupplierPayables(context: ReportContext): Promise<ReportDocument> {
  const rows = await getSupplierPayables(context.range, context.filters);

  const columns: ReportColumn[] = [
    { key: "supplier", label: "Supplier", kind: "text", width: 26 },
    { key: "bills", label: "Open bills", kind: "integer", width: 11 },
    { key: "billed", label: "Billed INR", kind: "money", width: 15 },
    { key: "paid", label: "Paid INR", kind: "money", width: 14 },
    { key: "outstanding", label: "Outstanding INR", kind: "money", width: 16 },
    { key: "overdue", label: "Overdue INR", kind: "money", width: 14 },
    { key: "oldestDue", label: "Oldest due", kind: "date", width: 13 },
  ];

  const data = rows.map<ReportCell[]>((row) => [
    row.supplierName,
    row.bills,
    row.billed,
    row.paid,
    row.outstanding,
    row.overdue,
    row.oldestDue,
  ]);

  return {
    ...documentFor(
      "supplier-payables",
      context,
      REPORT_LABELS["supplier-payables"],
      `Outstanding supplier bills as at ${formatDate(context.range.to)}, counting payments made up to that date.`,
    ),
    tables: [
      table(
        "supplier-payables",
        "Supplier payables",
        "Only bills with an outstanding balance are included.",
        columns,
        data,
        buildTotals(columns, data),
        "No supplier payables match this period and filters.",
      ),
    ],
  };
}

async function buildCustomerReceivables(context: ReportContext): Promise<ReportDocument> {
  const rows = await getCustomerReceivables(context.range, context.filters);

  const columns: ReportColumn[] = [
    { key: "recipient", label: "Recipient", kind: "text", width: 26 },
    { key: "bills", label: "Open bills", kind: "integer", width: 11 },
    { key: "pieces", label: "Pieces", kind: "integer", width: 10 },
    { key: "billed", label: "Billed INR", kind: "money", width: 15 },
    { key: "received", label: "Received INR", kind: "money", width: 14 },
    { key: "outstanding", label: "Outstanding INR", kind: "money", width: 16 },
    { key: "overdue", label: "Overdue INR", kind: "money", width: 14 },
    { key: "oldestDue", label: "Oldest due", kind: "date", width: 13 },
  ];

  const data = rows.map<ReportCell[]>((row) => [
    row.recipient,
    row.bills,
    row.pieces,
    row.billed,
    row.received,
    row.outstanding,
    row.overdue,
    row.oldestDue,
  ]);

  return {
    ...documentFor(
      "customer-receivables",
      context,
      REPORT_LABELS["customer-receivables"],
      `Outstanding customer bills as at ${formatDate(context.range.to)}, counting payments received up to that date.`,
    ),
    tables: [
      table(
        "customer-receivables",
        "Customer receivables",
        "Only dispatches with an outstanding balance are included.",
        columns,
        data,
        buildTotals(columns, data),
        "No customer receivables match this period and filters.",
      ),
    ],
  };
}

async function buildOverduePayments(context: ReportContext): Promise<ReportDocument> {
  const [receivableRows, payableRows] = await Promise.all([
    getOverdueReceivables(context.range, context.filters),
    getOverduePayables(context.range, context.filters),
  ]);

  const receivableColumns: ReportColumn[] = [
    { key: "date", label: "Dispatch date", kind: "date", width: 13 },
    { key: "recipient", label: "Recipient", kind: "text", width: 23 },
    { key: "product", label: "Product", kind: "text", width: 22 },
    { key: "micron", label: "Micron", kind: "integer", width: 9, total: "none" },
    { key: "reference", label: "Reference", kind: "text", width: 11 },
    { key: "due", label: "Due date", kind: "date", width: 12 },
    { key: "days", label: "Days overdue", kind: "integer", width: 12, total: "none" },
    { key: "total", label: "Total INR", kind: "money", width: 14 },
    { key: "paid", label: "Received INR", kind: "money", width: 14 },
    { key: "outstanding", label: "Outstanding INR", kind: "money", width: 16 },
  ];

  const receivableData = receivableRows.map<ReportCell[]>((row) => [
    row.dispatchDate,
    row.recipient,
    row.productName,
    row.micron,
    row.reference,
    row.dueDate,
    row.daysOverdue,
    row.totalAmount,
    row.paidAmount,
    row.outstandingAmount,
  ]);

  const payableColumns: ReportColumn[] = [
    { key: "date", label: "Receipt date", kind: "date", width: 13 },
    { key: "supplier", label: "Supplier", kind: "text", width: 23 },
    { key: "billNo", label: "Bill no", kind: "text", width: 13 },
    { key: "material", label: "Material", kind: "text", width: 14 },
    { key: "micron", label: "Micron", kind: "integer", width: 9, total: "none" },
    { key: "due", label: "Due date", kind: "date", width: 12 },
    { key: "days", label: "Days overdue", kind: "integer", width: 12, total: "none" },
    { key: "total", label: "Total INR", kind: "money", width: 14 },
    { key: "paid", label: "Paid INR", kind: "money", width: 14 },
    { key: "outstanding", label: "Outstanding INR", kind: "money", width: 16 },
  ];

  const payableData = payableRows.map<ReportCell[]>((row) => [
    row.receiptDate,
    row.supplierName,
    row.billNo,
    row.materialType,
    row.micron,
    row.dueDate,
    row.daysOverdue,
    row.totalAmount,
    row.paidAmount,
    row.outstandingAmount,
  ]);

  return {
    ...documentFor(
      "overdue-payments",
      context,
      REPORT_LABELS["overdue-payments"],
      `Bills past their due date as at ${formatDate(context.range.to)}, counting payments made up to that date.`,
    ),
    tables: [
      table(
        "overdue-receivables",
        "Overdue customer payments",
        "Dispatches whose due date has passed and still have a balance.",
        receivableColumns,
        receivableData,
        buildTotals(receivableColumns, receivableData, { date: "Total" }),
        "No overdue customer payments match this period and filters.",
      ),
      table(
        "overdue-payables",
        "Overdue supplier payments",
        "Material bills whose due date has passed and still have a balance.",
        payableColumns,
        payableData,
        buildTotals(payableColumns, payableData, { date: "Total" }),
        "No overdue supplier payments match this period and filters.",
      ),
    ],
  };
}

async function buildGstSummary(context: ReportContext): Promise<ReportDocument> {
  const rows = await getGstSummary(context.range, context.filters);

  const columns: ReportColumn[] = [
    { key: "month", label: "Month", kind: "text", width: 12 },
    { key: "taxableSales", label: "Taxable sales INR", kind: "money", width: 17 },
    { key: "outputGst", label: "Output GST INR", kind: "money", width: 15 },
    { key: "taxablePurchases", label: "Taxable purchases INR", kind: "money", width: 19 },
    { key: "inputGst", label: "Input GST INR", kind: "money", width: 15 },
    { key: "netGst", label: "Net GST INR", kind: "money", width: 15 },
  ];

  const data = rows.map<ReportCell[]>((row) => [
    formatMonthLabel(row.month),
    row.taxableSales,
    row.outputGst,
    row.taxablePurchases,
    row.inputGst,
    row.netGst,
  ]);

  return {
    ...documentFor(
      "gst-summary",
      context,
      REPORT_LABELS["gst-summary"],
      "GST on sales and purchases, grouped by calendar month in the selected period.",
    ),
    tables: [
      table(
        "gst-summary",
        "GST summary",
        "Net GST is output GST on sales minus input GST on purchases.",
        columns,
        data,
        buildTotals(columns, data),
        "No GST records in this period.",
      ),
    ],
  };
}

async function buildRevenueVsCost(context: ReportContext): Promise<ReportDocument> {
  const rows = await getRevenueVsCost(context.range, context.filters);

  const columns: ReportColumn[] = [
    { key: "month", label: "Month", kind: "text", width: 12 },
    { key: "revenue", label: "Revenue (ex-GST) INR", kind: "money", width: 18 },
    { key: "cost", label: "Estimated material cost INR", kind: "money", width: 22 },
    { key: "margin", label: "Gross margin INR", kind: "money", width: 16 },
    { key: "marginPct", label: "Margin %", kind: "percent", width: 12, total: "none" },
  ];

  const data = rows.map<ReportCell[]>((row) => [
    formatMonthLabel(row.month),
    row.revenue,
    row.estimatedCost,
    row.grossMargin,
    row.marginPct,
  ]);

  const totalRevenue = rows.reduce((sum, row) => sum + row.revenue, 0);
  const totalCost = rows.reduce((sum, row) => sum + row.estimatedCost, 0);
  const totalMargin = totalRevenue - totalCost;

  return {
    ...documentFor(
      "revenue-vs-cost",
      context,
      REPORT_LABELS["revenue-vs-cost"],
      "Revenue before GST compared with estimated material cost, grouped by month.",
    ),
    tables: [
      table(
        "revenue-vs-cost",
        "Revenue vs cost",
        "Cost uses the weighted-average purchase rate for the material consumed by production.",
        columns,
        data,
        buildTotals(columns, data, {
          marginPct: totalRevenue > 0 ? (totalMargin / totalRevenue) * 100 : 0,
        }),
        "No dispatched sales in this period.",
      ),
    ],
  };
}

async function buildProfit(context: ReportContext): Promise<ReportDocument> {
  const rows = await getProfitByProduct(context.range, context.filters);

  const columns: ReportColumn[] = [
    { key: "product", label: "Product", kind: "text", width: 28 },
    { key: "micron", label: "Micron", kind: "integer", width: 10, total: "none" },
    { key: "pieces", label: "Pieces", kind: "integer", width: 11 },
    { key: "dispatchedKg", label: "Dispatched kg", kind: "kg", width: 14 },
    { key: "revenue", label: "Revenue (ex-GST) INR", kind: "money", width: 18 },
    { key: "cost", label: "Estimated cost INR", kind: "money", width: 18 },
    { key: "margin", label: "Gross margin INR", kind: "money", width: 16 },
    { key: "marginPct", label: "Margin %", kind: "percent", width: 12, total: "none" },
  ];

  const data = rows.map<ReportCell[]>((row) => [
    row.productName,
    row.micron,
    row.pieces,
    row.dispatchedKg,
    row.revenue,
    row.estimatedCost,
    row.grossMargin,
    row.marginPct,
  ]);

  const totalRevenue = rows.reduce((sum, row) => sum + row.revenue, 0);
  const totalCost = rows.reduce((sum, row) => sum + row.estimatedCost, 0);
  const totalMargin = totalRevenue - totalCost;

  return {
    ...documentFor(
      "profit",
      context,
      REPORT_LABELS.profit,
      "Estimated gross margin by product using revenue before GST and estimated material cost.",
    ),
    tables: [
      table(
        "profit",
        "Profit by product",
        "Material cost per piece is estimated from production runs and the weighted-average purchase rate.",
        columns,
        data,
        buildTotals(columns, data, {
          marginPct: totalRevenue > 0 ? (totalMargin / totalRevenue) * 100 : 0,
        }),
        "No dispatched sales in this period.",
      ),
    ],
  };
}

type ComparisonMetric = {
  label: string;
  current: number;
  previous: number;
};

function comparisonData(metrics: ComparisonMetric[]): ReportCell[][] {
  return metrics.map<ReportCell[]>((metric) => [
    metric.label,
    metric.current,
    metric.previous,
    metric.current - metric.previous,
    percentChange(metric.current, metric.previous),
  ]);
}

async function buildComparison(context: ReportContext): Promise<ReportDocument> {
  const previous = calculatePreviousRange(context.range);
  const [current, before] = await Promise.all([
    getReportSummary(context.range, context.filters),
    getReportSummary(previous, context.filters),
  ]);

  function comparisonTable(
    key: string,
    title: string,
    description: string,
    kind: ReportColumn["kind"],
    metrics: ComparisonMetric[],
  ): ReportTable {
    const columns: ReportColumn[] = [
      { key: "metric", label: "Metric", kind: "text", width: 30 },
      { key: "current", label: "This period", kind, width: 16 },
      { key: "previous", label: "Previous period", kind, width: 17 },
      { key: "change", label: "Change", kind, width: 14 },
      { key: "changePct", label: "Change %", kind: "percent", width: 12, total: "none" },
    ];

    const data = comparisonData(metrics);
    return table(
      key,
      title,
      description,
      columns,
      data,
      buildTotals(columns, data),
      "No records in either period.",
    );
  }

  return {
    ...documentFor(
      "comparison",
      context,
      REPORT_LABELS.comparison,
      `This period compared with ${formatDate(previous.from)} to ${formatDate(previous.to)}.`,
    ),
    tables: [
      comparisonTable(
        "comparison-operations",
        "Production and dispatch counts",
        "The same filters are applied to both periods.",
        "integer",
        [
          { label: "Production runs", current: current.productionRuns, previous: before.productionRuns },
          { label: "Pieces produced", current: current.piecesProduced, previous: before.piecesProduced },
          { label: "Dispatches", current: current.dispatches, previous: before.dispatches },
          {
            label: "Pieces dispatched",
            current: current.piecesDispatched,
            previous: before.piecesDispatched,
          },
          { label: "Sale pieces", current: current.salePieces, previous: before.salePieces },
          {
            label: "Wholesale pieces",
            current: current.wholesalePieces,
            previous: before.wholesalePieces,
          },
        ],
      ),
      comparisonTable(
        "comparison-material",
        "Material",
        "Consumption and wastage in kilograms.",
        "kg",
        [
          {
            label: "Material consumed kg",
            current: current.materialConsumedKg,
            previous: before.materialConsumedKg,
          },
          { label: "Wastage kg", current: current.wastageKg, previous: before.wastageKg },
        ],
      ),
      comparisonTable(
        "comparison-sales",
        "Sales value",
        "Revenue includes GST, matching the summary headline.",
        "money",
        [
          {
            label: "Sale revenue INR",
            current: current.saleRevenue,
            previous: before.saleRevenue,
          },
          {
            label: "Wholesale revenue INR",
            current: current.wholesaleRevenue,
            previous: before.wholesaleRevenue,
          },
          { label: "Total revenue INR", current: current.revenue, previous: before.revenue },
        ],
      ),
    ],
  };
}

const TREND_TITLES: Record<TrendGranularity, string> = {
  day: "Daily trend",
  week: "Weekly trend",
  month: "Monthly trend",
};

const TREND_DESCRIPTIONS: Record<TrendGranularity, string> = {
  day: "Production and dispatches grouped by calendar day.",
  week: "Production and dispatches grouped by week (Monday start).",
  month: "Production and dispatches grouped by calendar month.",
};

async function buildTrends(context: ReportContext): Promise<ReportDocument> {
  const rowsByGranularity = await Promise.all(
    TREND_GRANULARITIES.map((granularity) =>
      getTrendRows(context.range, context.filters, granularity),
    ),
  );

  const columns: ReportColumn[] = [
    { key: "period", label: "Period", kind: "text", width: 20 },
    { key: "runs", label: "Production runs", kind: "integer", width: 15 },
    { key: "produced", label: "Pieces produced", kind: "integer", width: 15 },
    { key: "material", label: "Material kg", kind: "kg", width: 14 },
    { key: "wastage", label: "Wastage kg", kind: "kg", width: 13 },
    { key: "dispatches", label: "Dispatches", kind: "integer", width: 12 },
    { key: "dispatched", label: "Pieces dispatched", kind: "integer", width: 16 },
    { key: "revenue", label: "Revenue INR", kind: "money", width: 15 },
  ];

  const tables = TREND_GRANULARITIES.map((granularity, index) => {
    const rows = rowsByGranularity[index];
    const data = rows.map<ReportCell[]>((row) => [
      formatTrendPeriod(row.period, granularity),
      row.productionRuns,
      row.piecesProduced,
      row.materialKg,
      row.wastageKg,
      row.dispatches,
      row.piecesDispatched,
      row.revenue,
    ]);

    return table(
      `trends-${granularity}`,
      TREND_TITLES[granularity],
      TREND_DESCRIPTIONS[granularity],
      columns,
      data,
      buildTotals(columns, data),
      "No production or dispatches in this range.",
    );
  });

  return {
    ...documentFor(
      "trends",
      context,
      REPORT_LABELS.trends,
      "Daily, weekly and monthly movement in production and sales.",
    ),
    tables,
  };
}

async function buildTopProducts(context: ReportContext): Promise<ReportDocument> {
  const previous = calculatePreviousRange(context.range);
  const [currentRows, previousRows] = await Promise.all([
    getSalesByProduct(context.range, context.filters),
    getSalesByProduct(previous, context.filters),
  ]);

  const previousByKey = new Map(
    previousRows.map((row) => [`${row.productName}\u0000${row.micron}`, row.amount]),
  );

  const columns: ReportColumn[] = [
    { key: "rank", label: "#", kind: "integer", width: 6, total: "none" },
    { key: "product", label: "Product", kind: "text", width: 28 },
    { key: "micron", label: "Micron", kind: "integer", width: 10, total: "none" },
    { key: "pieces", label: "Pieces", kind: "integer", width: 12 },
    { key: "amount", label: "Revenue INR", kind: "money", width: 15 },
    { key: "previous", label: "Previous INR", kind: "money", width: 15 },
    { key: "change", label: "Change INR", kind: "money", width: 14 },
    { key: "changePct", label: "Change %", kind: "percent", width: 12, total: "none" },
  ];

  const data = currentRows.slice(0, 10).map<ReportCell[]>((row, index) => {
    const before = previousByKey.get(`${row.productName}\u0000${row.micron}`) ?? 0;
    return [
      index + 1,
      row.productName,
      row.micron,
      row.pieces,
      row.amount,
      before,
      row.amount - before,
      percentChange(row.amount, before),
    ];
  });

  return {
    ...documentFor(
      "top-products",
      context,
      REPORT_LABELS["top-products"],
      `Top 10 products by sales value, compared with ${formatDate(previous.from)} to ${formatDate(previous.to)}.`,
    ),
    tables: [
      table(
        "top-products",
        "Top products",
        "Ranked by revenue in the selected period.",
        columns,
        data,
        buildTotals(columns, data),
        "No dispatched sales in this period.",
      ),
    ],
  };
}

async function buildTopRecipients(context: ReportContext): Promise<ReportDocument> {
  const previous = calculatePreviousRange(context.range);
  const [currentRows, previousRows] = await Promise.all([
    getSalesByRecipient(context.range, context.filters),
    getSalesByRecipient(previous, context.filters),
  ]);

  const previousByKey = new Map(previousRows.map((row) => [row.recipient, row.amount]));

  const columns: ReportColumn[] = [
    { key: "rank", label: "#", kind: "integer", width: 6, total: "none" },
    { key: "recipient", label: "Recipient", kind: "text", width: 28 },
    { key: "dispatches", label: "Dispatches", kind: "integer", width: 12 },
    { key: "pieces", label: "Pieces", kind: "integer", width: 12 },
    { key: "amount", label: "Revenue INR", kind: "money", width: 15 },
    { key: "previous", label: "Previous INR", kind: "money", width: 15 },
    { key: "change", label: "Change INR", kind: "money", width: 14 },
    { key: "changePct", label: "Change %", kind: "percent", width: 12, total: "none" },
  ];

  const data = currentRows.slice(0, 10).map<ReportCell[]>((row, index) => {
    const before = previousByKey.get(row.recipient) ?? 0;
    return [
      index + 1,
      row.recipient,
      row.dispatches,
      row.pieces,
      row.amount,
      before,
      row.amount - before,
      percentChange(row.amount, before),
    ];
  });

  return {
    ...documentFor(
      "top-recipients",
      context,
      REPORT_LABELS["top-recipients"],
      `Top 10 recipients by sales value, compared with ${formatDate(previous.from)} to ${formatDate(previous.to)}.`,
    ),
    tables: [
      table(
        "top-recipients",
        "Top recipients",
        "Ranked by revenue in the selected period.",
        columns,
        data,
        buildTotals(columns, data),
        "No dispatched sales in this period.",
      ),
    ],
  };
}

export async function buildReportDocument(
  report: ReportName,
  context: ReportContext,
): Promise<ReportDocument> {
  switch (report) {
    case "summary":
      return buildSummary(context);
    case "production":
      return buildProduction(context);
    case "material":
      return buildMaterial(context);
    case "products":
      return buildProducts(context);
    case "recipients":
      return buildRecipients(context);
    case "users":
      return buildUsers(context);
    case "production-register":
      return buildProductionRegister(context);
    case "dispatch-register":
      return buildDispatchRegister(context);
    case "purchase-register":
      return buildPurchaseRegister(context);
    case "raw-material-stock":
      return buildRawMaterialStock(context);
    case "finished-goods-stock":
      return buildFinishedGoodsStock(context);
    case "stock-valuation":
      return buildStockValuation(context);
    case "low-stock":
      return buildLowStock(context);
    case "stock-aging":
      return buildStockAging(context);
    case "supplier-payables":
      return buildSupplierPayables(context);
    case "customer-receivables":
      return buildCustomerReceivables(context);
    case "overdue-payments":
      return buildOverduePayments(context);
    case "gst-summary":
      return buildGstSummary(context);
    case "revenue-vs-cost":
      return buildRevenueVsCost(context);
    case "profit":
      return buildProfit(context);
    case "comparison":
      return buildComparison(context);
    case "trends":
      return buildTrends(context);
    case "top-products":
      return buildTopProducts(context);
    case "top-recipients":
      return buildTopRecipients(context);
  }
}

export async function buildAllReportDocuments(
  context: ReportContext,
): Promise<ReportDocument[]> {
  return Promise.all(REPORT_NAMES.map((report) => buildReportDocument(report, context)));
}
