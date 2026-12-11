import { isIP } from "node:net";
import ExcelJS from "exceljs";
import { formatDate } from "@/lib/format";
import {
  columnAlignment,
  columnNumberFormat,
  defaultColumnWidth,
  hasTotals,
  safeSheetName,
  type ReportCell,
  type ReportColumn,
  type ReportDocument,
} from "@/lib/report-model";

/**
 * Builds a formatted .xlsx workbook from one or more report documents.
 *
 * Each document becomes its own sheet with a title block, frozen header,
 * filters, column widths, number formats and a totals row.
 */

const HEADER_FILL = "FF0F172A";
const TOTALS_FILL = "FFF1F5F9";
const BORDER_COLOR = "FFCBD5E1";
const MUTED_TEXT = "FF64748B";
const MAX_LOGO_BYTES = 2_000_000;

type ReportLogo = {
  buffer: ArrayBuffer;
  extension: "png" | "jpeg" | "gif";
};

function isPrivateIpv4(hostname: string): boolean {
  const parts = hostname.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false;
  }
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a >= 224)
  );
}

function isBlockedLogoHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (!host) return true;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    return true;
  }

  const ipVersion = isIP(host);
  if (ipVersion === 4) return isPrivateIpv4(host);
  if (ipVersion === 6) {
    const normalized = host.replace(/^\[|\]$/g, "").toLowerCase();
    return (
      normalized === "::1" ||
      normalized === "::" ||
      normalized.startsWith("fc") ||
      normalized.startsWith("fd") ||
      normalized.startsWith("fe8") ||
      normalized.startsWith("fe9") ||
      normalized.startsWith("fea") ||
      normalized.startsWith("feb") ||
      normalized.startsWith("::ffff:127.") ||
      normalized.startsWith("::ffff:10.") ||
      normalized.startsWith("::ffff:192.168.") ||
      normalized.startsWith("::ffff:169.254.")
    );
  }

  // Block literal/private IPs only; DNS-resolved private targets are a deeper SSRF
  // class. This app's logo URL is admin-configured, so blocking local/special hosts
  // removes the obvious internal-network footgun while keeping public URLs working.
  return false;
}

function isAllowedLogoUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return false;
    if (url.username || url.password) return false;
    return !isBlockedLogoHost(url.hostname);
  } catch {
    return false;
  }
}

/**
 * Downloads a public logo for embedding in the workbook.
 *
 * A broken, slow, or unsafe URL must never stop a report from downloading, so
 * every failure simply falls back to the text title block.
 */
async function loadReportLogo(url: string | undefined): Promise<ReportLogo | null> {
  if (!url || !isAllowedLogoUrl(url)) return null;

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
      redirect: "error",
    });
    if (!response.ok) return null;

    const contentType =
      response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
    const extension = contentType.includes("png")
      ? "png"
      : contentType.includes("jpeg") || contentType.includes("jpg")
        ? "jpeg"
        : contentType.includes("gif")
          ? "gif"
          : null;

    if (!extension) return null;

    const bytes = await response.arrayBuffer();
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_LOGO_BYTES) return null;

    return { buffer: bytes, extension };
  } catch {
    return null;
  }
}

function lastColumn(document: ReportDocument): number {
  return Math.max(2, ...document.tables.map((table) => table.columns.length));
}

function writeTitleBlock(
  worksheet: ExcelJS.Worksheet,
  document: ReportDocument,
  columns: number,
  logoImageId: number | null,
): number {
  const rows: { text: string; size: number; bold: boolean; color: string }[] = [
    { text: document.companyName, size: 16, bold: true, color: HEADER_FILL },
  ];

  if (document.companyAddress) {
    rows.push({
      text: document.companyAddress,
      size: 10,
      bold: false,
      color: MUTED_TEXT,
    });
  }

  rows.push(
    { text: document.title, size: 12, bold: true, color: HEADER_FILL },
    {
      text: `Period: ${formatDate(document.range.from)} to ${formatDate(document.range.to)}`,
      size: 10,
      bold: false,
      color: MUTED_TEXT,
    },
  );

  if (document.filterSummary.length > 0) {
    rows.push({
      text: `Filters: ${document.filterSummary.join(" · ")}`,
      size: 10,
      bold: false,
      color: MUTED_TEXT,
    });
  }

  rows.push({
    text: `Generated by ${document.generatedBy} on ${document.generatedAt}`,
    size: 10,
    bold: false,
    color: MUTED_TEXT,
  });

  let rowNumber = 1;

  if (logoImageId !== null) {
    worksheet.addImage(logoImageId, {
      tl: { col: 0, row: 0 },
      ext: { width: 88, height: 40 },
    });
    // Leave the first three rows for the embedded logo.
    rowNumber = 4;
  }

  for (const row of rows) {
    const cell = worksheet.getCell(rowNumber, 1);
    cell.value = row.text;
    cell.font = { name: "Calibri", size: row.size, bold: row.bold, color: { argb: row.color } };
    cell.alignment = { vertical: "middle" };
    worksheet.mergeCells(rowNumber, 1, rowNumber, columns);
    worksheet.getRow(rowNumber).height = row.size >= 16 ? 24 : row.size >= 12 ? 20 : 16;
    rowNumber += 1;
  }

  return rowNumber + 1;
}

function writeCell(cell: ExcelJS.Cell, value: ReportCell, column: ReportColumn): void {
  if (value === null || value === undefined) {
    cell.value = null;
    return;
  }

  let horizontal = columnAlignment(column);

  if (column.kind === "date") {
    const text = String(value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
      const [year, month, day] = text.split("-").map(Number);
      // Noon UTC avoids an off-by-one date in timezones behind UTC.
      cell.value = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
      cell.numFmt = "dd-mm-yyyy";
    } else {
      // Totals rows may put a label such as "Total" in a date column.
      cell.value = text;
      horizontal = "left";
    }
  } else if (column.kind === "text") {
    cell.value = String(value);
  } else {
    cell.value = value;
    const numberFormat = columnNumberFormat(column.kind);
    if (numberFormat) cell.numFmt = numberFormat;
  }

  cell.alignment = {
    horizontal,
    vertical: "top",
    wrapText: column.kind === "text",
  };
}

type TableWriteResult = {
  headerRow: number;
  dataStart: number;
  nextRow: number;
};

function writeTable(
  worksheet: ExcelJS.Worksheet,
  table: ReportDocument["tables"][number],
  startRow: number,
): TableWriteResult {
  const columns = table.columns;
  const lastCol = Math.max(1, columns.length);

  const titleCell = worksheet.getCell(startRow, 1);
  titleCell.value = table.title;
  titleCell.font = { name: "Calibri", size: 11, bold: true, color: { argb: HEADER_FILL } };
  titleCell.alignment = { vertical: "middle" };
  worksheet.mergeCells(startRow, 1, startRow, lastCol);
  worksheet.getRow(startRow).height = 18;

  let rowNumber = startRow + 1;

  if (table.description) {
    const descriptionCell = worksheet.getCell(rowNumber, 1);
    descriptionCell.value = table.description;
    descriptionCell.font = {
      name: "Calibri",
      size: 9,
      italic: true,
      color: { argb: MUTED_TEXT },
    };
    descriptionCell.alignment = { vertical: "middle", wrapText: true };
    worksheet.mergeCells(rowNumber, 1, rowNumber, lastCol);
    rowNumber += 1;
  }

  const headerRow = rowNumber;

  columns.forEach((column, index) => {
    const cell = worksheet.getCell(headerRow, index + 1);
    cell.value = column.label;
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
    cell.alignment = { horizontal: columnAlignment(column), vertical: "middle", wrapText: true };
    cell.border = { bottom: { style: "thin", color: { argb: BORDER_COLOR } } };
  });

  worksheet.getRow(headerRow).height = 28;
  rowNumber += 1;

  const dataStart = rowNumber;

  for (const row of table.rows) {
    columns.forEach((column, index) => {
      const cell = worksheet.getCell(rowNumber, index + 1);
      writeCell(cell, row[index] ?? null, column);
      cell.font = { name: "Calibri", size: 10 };
      cell.border = { bottom: { style: "hair", color: { argb: BORDER_COLOR } } };
    });
    rowNumber += 1;
  }

  if (hasTotals(table) && table.totals) {
    columns.forEach((column, index) => {
      const cell = worksheet.getCell(rowNumber, index + 1);
      writeCell(cell, table.totals?.[index] ?? null, column);
      cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: HEADER_FILL } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: TOTALS_FILL } };
      cell.border = {
        top: { style: "thin", color: { argb: BORDER_COLOR } },
        bottom: { style: "double", color: { argb: BORDER_COLOR } },
      };
    });
    rowNumber += 1;
  }

  return { headerRow, dataStart, nextRow: rowNumber };
}

function buildReportSheet(
  workbook: ExcelJS.Workbook,
  document: ReportDocument,
  usedNames: Set<string>,
  logoImageId: number | null,
): ExcelJS.Worksheet {
  const worksheet = workbook.addWorksheet(safeSheetName(document.title, usedNames));
  const columns = lastColumn(document);

  let rowNumber = writeTitleBlock(worksheet, document, columns, logoImageId);

  const firstTable = document.tables[0];
  let firstHeaderRow: number | null = null;

  for (const table of document.tables) {
    const result = writeTable(worksheet, table, rowNumber);
    if (firstHeaderRow === null) firstHeaderRow = result.headerRow;
    rowNumber = result.nextRow + 1;
  }

  // Column widths follow the widest table on the sheet.
  const widest = document.tables.reduce(
    (current, table) => (table.columns.length > current.columns.length ? table : current),
    firstTable,
  );

  widest.columns.forEach((column, index) => {
    worksheet.getColumn(index + 1).width = defaultColumnWidth(column);
  });

  if (firstHeaderRow !== null) {
    worksheet.views = [{ state: "frozen", ySplit: firstHeaderRow }];

    // Excel supports one auto-filter per sheet, so only use it for a single table.
    if (document.tables.length === 1) {
      worksheet.autoFilter = {
        from: { row: firstHeaderRow, column: 1 },
        to: { row: firstHeaderRow, column: Math.max(1, firstTable.columns.length) },
      };
    }
  }

  worksheet.pageSetup = {
    paperSize: 9,
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
  };

  worksheet.headerFooter.oddFooter = `&L${document.companyName}&CGenerated ${document.generatedAt}&RPage &P of &N`;

  return worksheet;
}

function buildIndexSheet(
  workbook: ExcelJS.Workbook,
  documents: ReportDocument[],
  usedNames: Set<string>,
  logoImageId: number | null,
): ExcelJS.Worksheet {
  const worksheet = workbook.addWorksheet(safeSheetName("Index", usedNames));
  const columns = Math.max(3, ...documents.map((document) => lastColumn(document)));
  const first = documents[0];

  let titleRow = 1;

  if (logoImageId !== null) {
    worksheet.addImage(logoImageId, {
      tl: { col: 0, row: 0 },
      ext: { width: 88, height: 40 },
    });
    titleRow = 4;
  }

  const titleCell = worksheet.getCell(titleRow, 1);
  titleCell.value = `${first?.companyName ?? "Reports"} — report pack`;
  titleCell.font = { name: "Calibri", size: 16, bold: true, color: { argb: HEADER_FILL } };
  worksheet.mergeCells(titleRow, 1, titleRow, columns);
  worksheet.getRow(titleRow).height = 24;

  let metaRow = titleRow + 1;

  if (first?.companyAddress) {
    const addressCell = worksheet.getCell(metaRow, 1);
    addressCell.value = first.companyAddress;
    addressCell.font = { name: "Calibri", size: 10, color: { argb: MUTED_TEXT } };
    worksheet.mergeCells(metaRow, 1, metaRow, columns);
    metaRow += 1;
  }

  const metaCell = worksheet.getCell(metaRow, 1);
  metaCell.value = `Generated by ${first?.generatedBy ?? "—"} on ${first?.generatedAt ?? "—"}`;
  metaCell.font = { name: "Calibri", size: 10, color: { argb: MUTED_TEXT } };
  worksheet.mergeCells(metaRow, 1, metaRow, columns);

  const headerRow = metaRow + 2;
  const headers = ["#", "Report", "Period", "Description"];

  headers.forEach((label, index) => {
    const cell = worksheet.getCell(headerRow, index + 1);
    cell.value = label;
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
    cell.alignment = { vertical: "middle" };
  });

  documents.forEach((document, index) => {
    const row = headerRow + index + 1;
    const values: ReportCell[] = [
      index + 1,
      document.title,
      `${formatDate(document.range.from)} to ${formatDate(document.range.to)}`,
      document.description,
    ];

    values.forEach((value, columnIndex) => {
      const cell = worksheet.getCell(row, columnIndex + 1);
      cell.value = value;
      cell.font = { name: "Calibri", size: 10 };
      cell.alignment = { vertical: "top", wrapText: columnIndex === 3 };
      cell.border = { bottom: { style: "hair", color: { argb: BORDER_COLOR } } };
    });
  });

  worksheet.getColumn(1).width = 5;
  worksheet.getColumn(2).width = 32;
  worksheet.getColumn(3).width = 28;
  worksheet.getColumn(4).width = 60;
  worksheet.views = [{ state: "frozen", ySplit: headerRow }];

  return worksheet;
}

export async function buildReportsWorkbook(
  documents: ReportDocument[],
): Promise<Uint8Array> {
  if (documents.length === 0) {
    throw new Error("At least one report is required to build a workbook.");
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = documents[0]?.companyName ?? "JB Inventory";
  workbook.created = new Date();
  workbook.modified = new Date();

  const usedNames = new Set<string>();
  const logo = await loadReportLogo(documents[0]?.companyLogoUrl);
  const logoImageId = logo
    ? workbook.addImage({ buffer: logo.buffer, extension: logo.extension })
    : null;

  if (documents.length > 1) {
    buildIndexSheet(workbook, documents, usedNames, logoImageId);
  }

  for (const document of documents) {
    buildReportSheet(workbook, document, usedNames, logoImageId);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}
