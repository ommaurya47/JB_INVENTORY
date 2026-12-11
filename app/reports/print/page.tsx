import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/guard";
import {
  brandMark,
  formatDate,
  formatDateTimeIST,
} from "@/lib/format";
import {
  columnAlignment,
  formatReportCell,
  hasTotals,
  type ReportTable,
} from "@/lib/report-model";
import {
  isReportName,
  normaliseDateRange,
  parseReportFilters,
  reportPageHref,
} from "@/lib/reports";
import {
  buildAllReportDocuments,
  buildReportDocument,
  type ReportContext,
} from "@/lib/services/report-documents";
import { describeReportFilters } from "@/lib/services/reports";
import { getSettings } from "@/lib/services/settings";
import { PrintButton } from "./_components/print-button";

export const metadata: Metadata = { title: "Print reports" };

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

function PrintTable({ table }: { table: ReportTable }) {
  if (table.rows.length === 0) {
    return (
      <div className="border border-slate-300 px-3 py-4 text-center text-xs text-slate-500">
        {table.emptyMessage ?? "No records in this range."}
      </div>
    );
  }

  return (
    <div className="print-table">
      <table className="w-full border-collapse text-[10px] leading-snug">
        <thead>
          <tr className="bg-slate-100">
            {table.columns.map((column) => (
              <th
                key={column.key}
                className={`border border-slate-300 px-2 py-1.5 font-semibold ${
                  columnAlignment(column) === "right" ? "text-right" : "text-left"
                }`}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {table.columns.map((column, columnIndex) => (
                <td
                  key={column.key}
                  className={`border border-slate-200 px-2 py-1 ${
                    columnAlignment(column) === "right" ? "text-right" : "text-left"
                  }`}
                >
                  {formatReportCell(row[columnIndex] ?? null, column.kind)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {hasTotals(table) && table.totals && (
          <tfoot>
            <tr className="bg-slate-50 font-semibold">
              {table.columns.map((column, columnIndex) => (
                <td
                  key={column.key}
                  className={`border border-slate-300 px-2 py-1 ${
                    columnAlignment(column) === "right" ? "text-right" : "text-left"
                  }`}
                >
                  {columnIndex === 0 && !table.totals?.[0]
                    ? "Total"
                    : formatReportCell(table.totals?.[columnIndex] ?? null, column.kind)}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

const PRINT_CSS = `
@page { size: A4 landscape; margin: 10mm; }
@media print {
  body { background: white !important; }
  .print-toolbar { display: none !important; }
  .print-page { max-width: none !important; margin: 0 !important; padding: 0 !important; }
  .print-document { break-inside: auto; }
  .print-table table { page-break-inside: auto; }
  .print-table tr { page-break-inside: avoid; }
  .print-table thead { display: table-header-group; }
}
`;

export default async function PrintReportsPage({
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
  const requested = first(params.report);
  const selected = isReportName(requested) ? requested : null;
  const filterSummary = await describeReportFilters(filters);

  const context: ReportContext = {
    range,
    filters,
    filterSummary,
    // Print and Save-as-PDF always include every matching row.
    rowLimit: null,
    companyName: settings.companyName,
    companyAddress: settings.companyAddress,
    companyLogoUrl: settings.companyLogoUrl,
    generatedBy: user.name,
    generatedAt: formatDateTimeIST(),
  };

  const documents = selected
    ? [await buildReportDocument(selected, context)]
    : await buildAllReportDocuments(context);

  const heading = selected ? documents[0]?.title : "Report pack";
  const backHref = reportPageHref(range, filters);

  return (
    <div className="print-page mx-auto max-w-[1600px] bg-white p-6 text-slate-900">
      <style>{PRINT_CSS}</style>

      <div className="print-toolbar mb-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
        <p className="text-xs text-slate-500">
          Use your browser&apos;s print dialog and choose <strong>Save as PDF</strong>.
          This view includes every matching row.
        </p>
        <div className="flex items-center gap-2">
          <Link href={backHref} className="btn-secondary px-3 py-2 text-xs">
            Back to reports
          </Link>
          <PrintButton />
        </div>
      </div>

      <header className="mb-5 flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
        <div className="flex items-start gap-3">
          {settings.companyLogoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={settings.companyLogoUrl}
              alt={`${settings.companyName} logo`}
              className="h-14 w-14 rounded-lg border border-slate-200 object-contain p-1"
            />
          ) : (
            <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-slate-900 text-base font-black tracking-tight text-white">
              {brandMark(settings.companyName)}
            </span>
          )}
          <div>
            <p className="text-lg font-bold leading-tight">{settings.companyName}</p>
            {settings.companyAddress && (
              <p className="max-w-md whitespace-pre-line text-xs text-slate-600">
                {settings.companyAddress}
              </p>
            )}
            <p className="mt-1 text-xs text-slate-500">
              Generated by {user.name} on {context.generatedAt}
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-xl font-bold leading-tight">{heading}</p>
          <p className="text-xs text-slate-600">
            {formatDate(range.from)} to {formatDate(range.to)}
          </p>
          {filterSummary.length > 0 && (
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              {filterSummary.join(" · ")}
            </p>
          )}
        </div>
      </header>

      <div className="space-y-6">
        {documents.map((document, documentIndex) => (
          <section
            key={document.key}
            className="print-document"
            style={documentIndex > 0 ? { breakBefore: "page" } : undefined}
          >
            {!selected && (
              <div className="mb-2">
                <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
                  {document.title}
                </h2>
                <p className="text-xs text-slate-500">{document.description}</p>
              </div>
            )}

            <div className="space-y-4">
              {document.tables.map((table) => (
                <div key={table.key}>
                  <div className="mb-1 flex flex-wrap items-baseline justify-between gap-1">
                    <h3 className="text-xs font-semibold text-slate-900">{table.title}</h3>
                    {table.description && (
                      <p className="text-[10px] text-slate-500">{table.description}</p>
                    )}
                  </div>
                  <PrintTable table={table} />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      <footer className="mt-6 border-t border-slate-300 pt-2 text-[10px] text-slate-500">
        {settings.companyName} · {formatDate(range.from)} to {formatDate(range.to)} · Generated
        by {user.name} on {context.generatedAt}
      </footer>
    </div>
  );
}
