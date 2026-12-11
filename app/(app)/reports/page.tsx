import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/guard";
import {
  brandMark,
  formatDate,
  formatDateTimeIST,
  formatINR,
  formatKg,
  formatNumber,
  todayISO,
} from "@/lib/format";
import { RECEIPT_STATUS_LABELS } from "@/lib/receipts";
import type { ReportDocument } from "@/lib/report-model";
import {
  daysAgoISO,
  EMPTY_REPORT_FILTERS,
  hasReportFilters,
  INSIGHT_REPORTS,
  MONEY_REPORTS,
  normaliseDateRange,
  parseReportFilters,
  percentChange,
  previousRange,
  reportExportHref,
  reportFiltersQuery,
  reportPageHref,
  reportPrintHref,
  REPORT_CHANNELS,
  REPORT_PAYMENT_STATUSES,
  STOCK_REPORTS,
  type ReportFilters,
} from "@/lib/reports";
import { listMaterialTypes } from "@/lib/services/material";
import { listProducts } from "@/lib/services/product";
import { buildAllReportDocuments } from "@/lib/services/report-documents";
import { listReportPresets } from "@/lib/services/report-presets";
import {
  describeReportFilters,
  getReportSummary,
  listReportMicrons,
  listReportRecipients,
} from "@/lib/services/reports";
import { getSettings } from "@/lib/services/settings";
import { listUsers } from "@/lib/services/users";
import { deletePresetAction, savePresetAction } from "./presets/actions";
import { ReportTableView } from "./_components/report-table";

export const metadata: Metadata = { title: "Reports" };

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

const preciseNumber = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });

const CHANNEL_LABELS: Record<(typeof REPORT_CHANNELS)[number], string> = {
  sale: "Sale",
  wholesale: "Wholesale",
};

function ExportLink({
  href,
  label,
  primary = false,
}: {
  href: string;
  label: string;
  primary?: boolean;
}) {
  return (
    <a
      href={href}
      className={
        primary
          ? "btn-primary px-3 py-2 text-xs"
          : "rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
      }
    >
      {label}
    </a>
  );
}

function ChangeNote({ current, previous }: { current: number; previous: number }) {
  const change = percentChange(current, previous);

  if (change === null) {
    return <p className="mt-1 text-xs text-slate-400">No previous-period value</p>;
  }

  return (
    <p
      className={`mt-1 text-xs font-medium ${
        change >= 0 ? "text-emerald-700" : "text-rose-700"
      }`}
    >
      {change >= 0 ? "+" : ""}
      {formatNumber(change)}% vs previous period
    </p>
  );
}

function ReportSection({
  document,
  filters,
}: {
  document: ReportDocument;
  filters: ReportFilters;
}) {
  return (
    <section className="card overflow-hidden">
      {document.tables.map((table, index) => (
        <div key={table.key}>
          <div
            className={`flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 ${
              index > 0 ? "border-t border-slate-200" : "border-b border-slate-200"
            }`}
          >
            <div>
              <h2 className="text-sm font-semibold text-slate-900">{table.title}</h2>
              {table.description && (
                <p className="text-xs text-slate-500">{table.description}</p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <ExportLink
                href={reportExportHref(
                  document.key,
                  "xlsx",
                  document.range,
                  filters,
                )}
                label="Excel"
              />
              <ExportLink
                href={reportExportHref(document.key, "csv", document.range, filters)}
                label="CSV"
              />
              <ExportLink
                href={reportPrintHref(document.key, document.range, filters)}
                label="Print / PDF"
              />
            </div>
          </div>
          <ReportTableView table={table} />
        </div>
      ))}
    </section>
  );
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [user, settings, params] = await Promise.all([
    requireUser(),
    getSettings(),
    searchParams,
  ]);

  const range = normaliseDateRange(first(params.from), first(params.to));
  const filters = parseReportFilters(params);
  const generatedAt = formatDateTimeIST();
  const filterSummary = await describeReportFilters(filters);
  const presetMessage = first(params.preset);

  const [
    summary,
    previousSummary,
    documents,
    products,
    materialTypes,
    users,
    microns,
    recipients,
    savedPresets,
  ] = await Promise.all([
    getReportSummary(range, filters),
    getReportSummary(previousRange(range), filters),
    buildAllReportDocuments({
      range,
      filters,
      filterSummary,
      rowLimit: 500,
      companyName: settings.companyName,
      companyAddress: settings.companyAddress,
      companyLogoUrl: settings.companyLogoUrl,
      generatedBy: user.name,
      generatedAt,
    }),
    listProducts({ includeArchived: true, limit: 500 }),
    listMaterialTypes(true),
    listUsers(),
    listReportMicrons(),
    listReportRecipients(),
    listReportPresets(),
  ]);

  const byKey = new Map(documents.map((document) => [document.key, document]));
  const production = byKey.get("production");
  const material = byKey.get("material");
  const salesByProduct = byKey.get("products");
  const salesByRecipient = byKey.get("recipients");
  const salesByUser = byKey.get("users");
  const productionRegister = byKey.get("production-register");
  const dispatchRegister = byKey.get("dispatch-register");
  const purchaseRegister = byKey.get("purchase-register");

  const stockReports = STOCK_REPORTS.flatMap((key) => {
    const document = byKey.get(key);
    return document ? [document] : [];
  });
  const moneyReports = MONEY_REPORTS.flatMap((key) => {
    const document = byKey.get(key);
    return document ? [document] : [];
  });
  const insightReports = INSIGHT_REPORTS.flatMap((key) => {
    const document = byKey.get(key);
    return document ? [document] : [];
  });

  const topProductRow = byKey.get("top-products")?.tables[0]?.rows[0];
  const topRecipientRow = byKey.get("top-recipients")?.tables[0]?.rows[0];
  const topProductName =
    typeof topProductRow?.[1] === "string" ? topProductRow[1] : null;
  const topProductAmount =
    typeof topProductRow?.[4] === "number" ? topProductRow[4] : 0;
  const topRecipientName =
    typeof topRecipientRow?.[1] === "string" ? topRecipientRow[1] : null;
  const topRecipientAmount =
    typeof topRecipientRow?.[4] === "number" ? topRecipientRow[4] : 0;

  const today = todayISO();
  const monthStart = `${today.slice(0, 7)}-01`;
  const yearStart = `${today.slice(0, 4)}-01-01`;

  const datePresets = [
    { label: "This month", from: monthStart, to: today },
    { label: "Last 30 days", from: daysAgoISO(30), to: today },
    { label: "This year", from: yearStart, to: today },
    { label: "All time", from: "2000-01-01", to: today },
  ];

  const activePreset = datePresets.find(
    (preset) => preset.from === range.from && preset.to === range.to,
  );
  const filtersActive = hasReportFilters(filters);
  const returnTo = reportPageHref(range, filters);
  const filtersQuery = reportFiltersQuery(filters);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-3 flex items-center gap-3">
            {settings.companyLogoUrl ? (
              // A plain img avoids Next image config for arbitrary logo hosts.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={settings.companyLogoUrl}
                alt={`${settings.companyName} logo`}
                className="h-12 w-12 rounded-xl border border-slate-200 bg-white object-contain p-1"
              />
            ) : (
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-sm font-black tracking-tight text-slate-950">
                {brandMark(settings.companyName)}
              </span>
            )}
            <div>
              <p className="text-sm font-semibold text-slate-900">{settings.companyName}</p>
              {settings.companyAddress && (
                <p className="max-w-md whitespace-pre-line text-xs text-slate-500">
                  {settings.companyAddress}
                </p>
              )}
            </div>
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
            Overview
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
            Reports
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Production, purchases, material consumption and sales for {formatDate(range.from)} to{" "}
            {formatDate(range.to)}.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Generated by {user.name} on {generatedAt}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <ExportLink
            href={reportExportHref("all", "xlsx", range, filters)}
            label="Export all (Excel)"
            primary
          />
          <a
            href={reportExportHref("all", "csv-excel", range, filters)}
            className="btn-secondary px-3 py-2 text-xs"
          >
            Export all (CSV)
          </a>
          <a
            href={reportPrintHref("all", range, filters)}
            className="btn-secondary px-3 py-2 text-xs"
          >
            Print / Save as PDF
          </a>
        </div>
      </header>

      {presetMessage && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800"
        >
          {presetMessage.slice(0, 200)}
        </div>
      )}

      <section className="card p-4">
        <form
          method="get"
          action="/reports"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <label className="block">
            <span className="label">From</span>
            <input
              type="date"
              name="from"
              defaultValue={range.from}
              className="field mt-1.5"
              aria-label="Report from date"
            />
          </label>
          <label className="block">
            <span className="label">To</span>
            <input
              type="date"
              name="to"
              defaultValue={range.to}
              className="field mt-1.5"
              aria-label="Report to date"
            />
          </label>
          <label className="block">
            <span className="label">Product</span>
            <select
              name="product"
              defaultValue={filters.productId ? String(filters.productId) : ""}
              className="field mt-1.5"
              aria-label="Filter by product"
            >
              <option value="">All products</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Micron</span>
            <select
              name="micron"
              defaultValue={filters.micron ? String(filters.micron) : ""}
              className="field mt-1.5"
              aria-label="Filter by micron"
            >
              <option value="">All microns</option>
              {microns.map((micron) => (
                <option key={micron} value={micron}>
                  {micron}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Material type</span>
            <select
              name="material"
              defaultValue={filters.materialTypeId ? String(filters.materialTypeId) : ""}
              className="field mt-1.5"
              aria-label="Filter by material type"
            >
              <option value="">All materials</option>
              {materialTypes.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                  {type.active ? "" : " (inactive)"}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Recipient</span>
            <select
              name="recipient"
              defaultValue={filters.recipient ?? ""}
              className="field mt-1.5"
              aria-label="Filter by recipient"
            >
              <option value="">All recipients</option>
              {recipients.map((recipient) => (
                <option key={recipient} value={recipient}>
                  {recipient}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Sale / wholesale</span>
            <select
              name="channel"
              defaultValue={filters.channel ?? ""}
              className="field mt-1.5"
              aria-label="Filter by sale or wholesale"
            >
              <option value="">Sale and wholesale</option>
              {REPORT_CHANNELS.map((channel) => (
                <option key={channel} value={channel}>
                  {CHANNEL_LABELS[channel]}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Team member</span>
            <select
              name="user"
              defaultValue={filters.userId ? String(filters.userId) : ""}
              className="field mt-1.5"
              aria-label="Filter by team member"
            >
              <option value="">All team members</option>
              {users.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                  {member.active ? "" : " (inactive)"}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Payment status</span>
            <select
              name="status"
              defaultValue={filters.paymentStatus ?? ""}
              className="field mt-1.5"
              aria-label="Filter by payment status"
            >
              <option value="">All payment statuses</option>
              {REPORT_PAYMENT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {RECEIPT_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
            <button type="submit" className="btn-primary">
              Apply filters
            </button>
            {filtersActive && (
              <Link
                href={reportPageHref(range, EMPTY_REPORT_FILTERS)}
                className="btn-secondary px-3 py-2 text-xs"
              >
                Clear filters
              </Link>
            )}
          </div>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {datePresets.map((preset) => {
            const active = activePreset?.label === preset.label;
            return (
              <Link
                key={preset.label}
                href={reportPageHref({ from: preset.from, to: preset.to }, filters)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                }`}
              >
                {preset.label}
              </Link>
            );
          })}
          {!activePreset && (
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
              Custom range
            </span>
          )}
        </div>

        {filterSummary.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-200 pt-3">
            <span className="text-xs font-medium text-slate-500">Filtered by:</span>
            {filterSummary.map((filter) => (
              <span
                key={filter}
                className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200"
              >
                {filter}
              </span>
            ))}
            <span className="text-xs text-slate-400">
              Filters apply only to reports that have that field.
            </span>
          </div>
        )}
      </section>

      <section className="card p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Saved presets</h2>
            <p className="text-xs text-slate-500">
              Shared date ranges and filters for the whole team. Saving with an existing
              name replaces that preset.
            </p>
          </div>
          <p className="text-xs text-slate-400">{savedPresets.length} saved</p>
        </div>

        {savedPresets.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {savedPresets.map((preset) => (
              <div
                key={preset.id}
                className="flex items-center overflow-hidden rounded-full border border-slate-200 bg-slate-50"
              >
                <Link
                  href={reportPageHref(preset.range, preset.filters)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
                  title={
                    preset.createdByName
                      ? `Updated ${preset.updatedAt} by ${preset.createdByName}`
                      : `Updated ${preset.updatedAt}`
                  }
                >
                  {preset.name}
                  <span className="ml-1.5 font-normal text-slate-400">
                    {formatDate(preset.range.from)} – {formatDate(preset.range.to)}
                  </span>
                </Link>
                <form action={deletePresetAction} className="border-l border-slate-200">
                  <input type="hidden" name="id" value={preset.id} />
                  <input type="hidden" name="returnTo" value={returnTo} />
                  <button
                    type="submit"
                    aria-label={`Delete preset ${preset.name}`}
                    className="px-2.5 py-1.5 text-sm leading-none text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                  >
                    ×
                  </button>
                </form>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-500">
            No saved presets yet. Set a date range and filters, then save them below.
          </p>
        )}

        <form
          action={savePresetAction}
          className="mt-4 flex flex-col gap-2 border-t border-slate-200 pt-3 sm:flex-row sm:items-end"
        >
          <input type="hidden" name="from" value={range.from} />
          <input type="hidden" name="to" value={range.to} />
          <input type="hidden" name="filters" value={filtersQuery} />
          <input type="hidden" name="returnTo" value={returnTo} />
          <div className="sm:max-w-xs sm:flex-1">
            <label htmlFor="presetName" className="label">
              Save current view
            </label>
            <input
              id="presetName"
              name="name"
              type="text"
              required
              maxLength={60}
              placeholder="e.g. Sharma monthly"
              className="field mt-1.5"
            />
          </div>
          <button type="submit" className="btn-secondary px-3 py-2 text-xs">
            Save preset
          </button>
        </form>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Material consumed</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {summary.materialConsumedKg > 0 ? formatKg(summary.materialConsumedKg) : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {summary.productionRuns > 0
              ? `${formatNumber(summary.productionRuns)} production runs`
              : "No production in this range"}
          </p>
          <ChangeNote
            current={summary.materialConsumedKg}
            previous={previousSummary.materialConsumedKg}
          />
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Pieces produced</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {formatNumber(summary.piecesProduced)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {summary.piecesProduced !== summary.calculatedPieces
              ? `${formatNumber(summary.calculatedPieces)} calculated before corrections`
              : `${formatNumber(summary.avgWastagePct)}% average wastage`}
          </p>
          <ChangeNote
            current={summary.piecesProduced}
            previous={previousSummary.piecesProduced}
          />
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Pieces dispatched</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {formatNumber(summary.piecesDispatched)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {summary.dispatches} dispatches · {formatNumber(summary.salePieces)} sale ·{" "}
            {formatNumber(summary.wholesalePieces)} wholesale
          </p>
          <ChangeNote
            current={summary.piecesDispatched}
            previous={previousSummary.piecesDispatched}
          />
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Sales value</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {summary.revenue > 0 ? formatINR(summary.revenue) : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Sale {formatINR(summary.saleRevenue)} · Wholesale{" "}
            {formatINR(summary.wholesaleRevenue)}
          </p>
          <ChangeNote current={summary.revenue} previous={previousSummary.revenue} />
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Top product</p>
          <p className="mt-2 truncate text-xl font-semibold tracking-tight text-slate-900">
            {topProductName ?? "—"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {topProductName
              ? `${formatINR(topProductAmount)} revenue in this period`
              : "No dispatched sales in this period"}
          </p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Top recipient</p>
          <p className="mt-2 truncate text-xl font-semibold tracking-tight text-slate-900">
            {topRecipientName ?? "—"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {topRecipientName
              ? `${formatINR(topRecipientAmount)} revenue in this period`
              : "No dispatched sales in this period"}
          </p>
        </div>
      </section>

      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            Comparison, trends and leaders
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Current period compared with {formatDate(previousRange(range).from)} to{" "}
            {formatDate(previousRange(range).to)}, plus daily, weekly and monthly movement.
          </p>
        </div>
        {insightReports.map((document) => (
          <ReportSection key={document.key} document={document} filters={filters} />
        ))}
      </div>

      {production && <ReportSection document={production} filters={filters} />}
      {material && <ReportSection document={material} filters={filters} />}
      {salesByProduct && <ReportSection document={salesByProduct} filters={filters} />}

      <div className="grid gap-6 lg:grid-cols-2">
        {salesByRecipient && (
          <ReportSection document={salesByRecipient} filters={filters} />
        )}
        {salesByUser && <ReportSection document={salesByUser} filters={filters} />}
      </div>

      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">Stock</h2>
          <p className="mt-1 text-sm text-slate-500">
            Closing stock and aging as at the end of the selected period ({formatDate(range.to)}).
            Stock is derived from saved receipts, production and dispatches.
          </p>
        </div>
        {stockReports.map((document) => (
          <ReportSection key={document.key} document={document} filters={filters} />
        ))}
      </div>

      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">Money</h2>
          <p className="mt-1 text-sm text-slate-500">
            Outstanding payments, GST and estimated margin. Outstanding balances count
            payments recorded up to {formatDate(range.to)}.
          </p>
        </div>
        {moneyReports.map((document) => (
          <ReportSection key={document.key} document={document} filters={filters} />
        ))}
      </div>

      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            Detail registers
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            The screen shows the latest 500 matching rows per register. Downloads and
            exports include every matching row.
          </p>
        </div>
        {productionRegister && (
          <ReportSection document={productionRegister} filters={filters} />
        )}
        {dispatchRegister && <ReportSection document={dispatchRegister} filters={filters} />}
        {purchaseRegister && <ReportSection document={purchaseRegister} filters={filters} />}
      </div>

      <p className="text-xs text-slate-500">
        Reports use saved records only. Pieces produced are the actual counts stored on each run;
        material is what production consumed, not what was purchased. Every table has Excel, CSV
        and print exports, the Excel workbook includes formatted totals and multiple sheets, and the
        print view can be saved as a PDF from your browser.
      </p>

      <p className="text-xs text-slate-400">
        Totals: {preciseNumber.format(summary.materialConsumedKg)} kg material,{" "}
        {preciseNumber.format(summary.wastageKg)} kg wastage, {summary.dispatches} dispatches.
      </p>
    </div>
  );
}
