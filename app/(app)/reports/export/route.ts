import { getCurrentUser } from "@/lib/auth/session";
import { formatDateTimeIST } from "@/lib/format";
import { buildReportCsv } from "@/lib/report-csv";
import { buildReportsWorkbook } from "@/lib/report-xlsx";
import { isReportName, normaliseDateRange, parseReportFilters, type ReportName } from "@/lib/reports";
import {
  buildAllReportDocuments,
  buildReportDocument,
  type ReportContext,
} from "@/lib/services/report-documents";
import { describeReportFilters } from "@/lib/services/reports";
import { getSettings } from "@/lib/services/settings";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type ExportFormat = "xlsx" | "csv" | "csv-excel";

function parseFormat(value: string | null): ExportFormat {
  if (value === "xlsx" || value === "csv-excel") return value;
  return "csv";
}

function reportContentType(format: ExportFormat): string {
  return format === "xlsx"
    ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    : "text/csv; charset=utf-8";
}

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return Response.redirect(new URL("/login?next=/reports", request.url), 303);
  }

  const url = new URL(request.url);
  const range = normaliseDateRange(url.searchParams.get("from"), url.searchParams.get("to"));
  const filters = parseReportFilters(url.searchParams);
  const requested = url.searchParams.get("report");
  const wantsAll = requested === "all";
  const report: ReportName = isReportName(requested) ? requested : "summary";
  const format = parseFormat(url.searchParams.get("format"));

  const settings = await getSettings();
  const filterSummary = await describeReportFilters(filters);
  const context: ReportContext = {
    range,
    filters,
    filterSummary,
    // Exports intentionally include every matching register row.
    rowLimit: null,
    companyName: settings.companyName,
    companyAddress: settings.companyAddress,
    companyLogoUrl: settings.companyLogoUrl,
    generatedBy: user.name,
    generatedAt: formatDateTimeIST(),
  };

  const documents = wantsAll
    ? await buildAllReportDocuments(context)
    : [await buildReportDocument(report, context)];

  const filenameBase = wantsAll
    ? `jb-reports-${range.from}-to-${range.to}`
    : `jb-${documents[0].filename}-${range.from}-to-${range.to}`;

  if (format === "xlsx") {
    const workbook = await buildReportsWorkbook(documents);
    const body = new Blob([workbook.buffer as ArrayBuffer], {
      type: reportContentType(format),
    });

    return new Response(body, {
      headers: {
        "content-type": reportContentType(format),
        "content-disposition": `attachment; filename="${filenameBase}.xlsx"`,
        "cache-control": "no-store",
      },
    });
  }

  const csv = buildReportCsv(documents, { excelFriendly: format === "csv-excel" });

  return new Response(`\uFEFF${csv}`, {
    headers: {
      "content-type": reportContentType(format),
      "content-disposition": `attachment; filename="${filenameBase}.csv"`,
      "cache-control": "no-store",
    },
  });
}
