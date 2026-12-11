import assert from "node:assert/strict";
import test from "node:test";
import {
  addDaysISO,
  addReportFilterParams,
  daysAgoISO,
  daysInclusive,
  EMPTY_REPORT_FILTERS,
  formatMonthLabel,
  formatTrendPeriod,
  hasReportFilters,
  INSIGHT_REPORTS,
  isIsoDate,
  MONEY_REPORTS,
  normaliseDateRange,
  parseReportFilters,
  parseStoredReportFilters,
  percentChange,
  previousRange,
  reportExportHref,
  reportFiltersQuery,
  reportPageHref,
  reportPrintHref,
  REPORT_FILENAMES,
  REPORT_LABELS,
  REPORT_NAMES,
  STOCK_REPORTS,
  toCsv,
  toCsvLine,
  toExcelCsv,
} from "../lib/reports";

test("validates real calendar dates", () => {
  assert.equal(isIsoDate("2026-11-04"), true);
  assert.equal(isIsoDate("2024-02-29"), true);
  assert.equal(isIsoDate("2026-02-29"), false);
  assert.equal(isIsoDate("2026-13-01"), false);
  assert.equal(isIsoDate("04-11-2026"), false);
  assert.equal(isIsoDate(""), false);
  assert.equal(isIsoDate(null), false);
});

test("keeps a valid range as entered", () => {
  assert.deepEqual(normaliseDateRange("2026-01-01", "2026-01-31"), {
    from: "2026-01-01",
    to: "2026-01-31",
  });
});

test("swaps a reversed range", () => {
  assert.deepEqual(normaliseDateRange("2026-01-31", "2026-01-01"), {
    from: "2026-01-01",
    to: "2026-01-31",
  });
});

test("falls back to the current month for invalid dates", () => {
  const range = normaliseDateRange("nonsense", "2026-13-40");

  assert.match(range.from, /^\d{4}-\d{2}-01$/);
  assert.match(range.to, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(range.from <= range.to);
});

test("date shortcuts return ISO dates in the past", () => {
  assert.match(daysAgoISO(30), /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(daysAgoISO(30) < daysAgoISO(0));
});

test("date arithmetic crosses month and leap boundaries", () => {
  assert.equal(addDaysISO("2026-03-01", -1), "2026-02-28");
  assert.equal(addDaysISO("2024-03-01", -1), "2024-02-29");
  assert.equal(addDaysISO("2026-12-31", 1), "2027-01-01");
  assert.equal(daysInclusive("2026-03-01", "2026-03-31"), 31);
  assert.equal(daysInclusive("2026-03-10", "2026-03-20"), 11);
});

test("a full calendar month compares with the previous calendar month", () => {
  assert.deepEqual(previousRange({ from: "2026-03-01", to: "2026-03-31" }), {
    from: "2026-02-01",
    to: "2026-02-28",
  });
  assert.deepEqual(previousRange({ from: "2024-03-01", to: "2024-03-31" }), {
    from: "2024-02-01",
    to: "2024-02-29",
  });
  assert.deepEqual(previousRange({ from: "2026-01-01", to: "2026-01-31" }), {
    from: "2025-12-01",
    to: "2025-12-31",
  });
});

test("a partial range compares with an equally long previous range", () => {
  assert.deepEqual(previousRange({ from: "2026-03-10", to: "2026-03-20" }), {
    from: "2026-02-27",
    to: "2026-03-09",
  });
});

test("CSV quotes commas, quotes and newlines", () => {
  const csv = toCsv(
    ["Name", "Notes"],
    [
      ["Plain", "No problem"],
      ["Sharma, Pet Store", 'He said "hello"'],
      ["Multi\nline", "ok"],
    ],
  );

  assert.equal(
    csv,
    'Name,Notes\r\nPlain,No problem\r\n"Sharma, Pet Store","He said ""hello"""\r\n"Multi\nline",ok\r\n',
  );
});

test("CSV blocks spreadsheet formula injection in text", () => {
  const csv = toCsv(["Recipient"], [["=HYPERLINK(\"http://evil\")"]]);
  assert.equal(csv, 'Recipient\r\n"\'=HYPERLINK(""http://evil"")"\r\n');

  // Numeric negatives stay numeric.
  const numbers = toCsv(["Amount"], [[-14]]);
  assert.equal(numbers, "Amount\r\n-14\r\n");
});

test("CSV handles empty values", () => {
  assert.equal(toCsv(["A", "B"], [[null, undefined]]), "A,B\r\n,\r\n");
});

test("CSV can append a totals row", () => {
  assert.equal(
    toCsv(
      ["A", "B"],
      [
        [1, 2],
        [3, 4],
      ],
      { totals: [4, 6] },
    ),
    "A,B\r\n1,2\r\n3,4\r\n4,6\r\n",
  );
});

test("CSV row encoder protects formulas", () => {
  assert.equal(toCsvLine(["=SUM(A1:A2)", 5]), "'=SUM(A1:A2),5");
});

test("Excel-friendly CSV starts with sep=, and includes metadata and totals", () => {
  const csv = toExcelCsv(
    ["Name", "Amount"],
    [
      ["Sharma, Pet Store", 100],
      ["Another shop", 250],
    ],
    {
      meta: [["JB Inventory"], ["Sales by recipient"], ["Period: 01 Nov 2026 to 30 Nov 2026"]],
      totals: ["Total", 350],
    },
  );

  assert.ok(csv.startsWith("sep=,\r\nJB Inventory\r\nSales by recipient\r\n"));
  assert.ok(csv.includes('"Sharma, Pet Store",100\r\n'));
  assert.ok(csv.includes("Another shop,250\r\n"));
  assert.ok(csv.endsWith("Total,350\r\n"));
});

test("parses valid report filters from a URL", () => {
  const params = new URLSearchParams({
    product: "12",
    micron: "250",
    material: "3",
    recipient: "  Sharma Pet Store  ",
    channel: "wholesale",
    user: "7",
    status: "overdue",
  });

  assert.deepEqual(parseReportFilters(params), {
    productId: 12,
    micron: 250,
    materialTypeId: 3,
    recipient: "Sharma Pet Store",
    channel: "wholesale",
    userId: 7,
    paymentStatus: "overdue",
  });
});

test("ignores invalid report filters", () => {
  const params = new URLSearchParams({
    product: "0",
    micron: "-5",
    material: "abc",
    recipient: "   ",
    channel: "retail",
    user: "1.5",
    status: "cancelled",
  });

  assert.deepEqual(parseReportFilters(params), EMPTY_REPORT_FILTERS);
  assert.equal(hasReportFilters(EMPTY_REPORT_FILTERS), false);
});

test("reads filters from Next.js search params and keeps the first value", () => {
  const filters = parseReportFilters({
    product: ["4", "9"],
    micron: "300",
    recipient: ["A", "B"],
  });

  assert.equal(filters.productId, 4);
  assert.equal(filters.micron, 300);
  assert.equal(filters.recipient, "A");
  assert.equal(filters.channel, null);
  assert.equal(hasReportFilters(filters), true);
});

test("filter params round-trip through a URL", () => {
  const filters = parseReportFilters(
    new URLSearchParams({
      product: "12",
      micron: "250",
      material: "3",
      recipient: "Sharma Pet Store",
      channel: "sale",
      user: "7",
      status: "partial",
    }),
  );

  const params = addReportFilterParams(new URLSearchParams({ from: "2026-01-01" }), filters);
  assert.equal(params.get("from"), "2026-01-01");
  assert.equal(params.get("product"), "12");
  assert.equal(params.get("micron"), "250");
  assert.equal(params.get("material"), "3");
  assert.equal(params.get("recipient"), "Sharma Pet Store");
  assert.equal(params.get("channel"), "sale");
  assert.equal(params.get("user"), "7");
  assert.equal(params.get("status"), "partial");
});

test("report links keep the range and active filters", () => {
  const range = { from: "2026-01-01", to: "2026-01-31" };
  const filters = { ...EMPTY_REPORT_FILTERS, productId: 5, paymentStatus: "unpaid" as const };

  assert.equal(
    reportPageHref(range, filters),
    "/reports?from=2026-01-01&to=2026-01-31&product=5&status=unpaid",
  );
  assert.equal(
    reportExportHref("dispatch-register", "xlsx", range, filters),
    "/reports/export?report=dispatch-register&format=xlsx&from=2026-01-01&to=2026-01-31&product=5&status=unpaid",
  );
  assert.equal(
    reportExportHref("all", "csv-excel", range, EMPTY_REPORT_FILTERS),
    "/reports/export?report=all&format=csv-excel&from=2026-01-01&to=2026-01-31",
  );
});

test("every report has a label, filename and a section", () => {
  for (const name of REPORT_NAMES) {
    assert.ok(REPORT_LABELS[name], `${name} is missing a label`);
    assert.ok(REPORT_FILENAMES[name], `${name} is missing a filename`);
    assert.match(REPORT_FILENAMES[name], /^[a-z0-9-]+$/);
  }

  const sectioned = [...STOCK_REPORTS, ...MONEY_REPORTS];
  assert.equal(new Set(sectioned).size, sectioned.length);
  for (const name of sectioned) {
    assert.ok(REPORT_NAMES.includes(name));
  }
});

test("formats database month keys for headings", () => {
  assert.equal(formatMonthLabel("2026-11"), "Nov 2026");
  assert.equal(formatMonthLabel("2024-02"), "Feb 2024");
  assert.equal(formatMonthLabel("2026-13"), "2026-13");
  assert.equal(formatMonthLabel("not-a-month"), "not-a-month");
});

test("formats trend periods for each granularity", () => {
  assert.equal(formatTrendPeriod("2026-11-04", "day"), "04 Nov 2026");
  assert.equal(formatTrendPeriod("2026-11-02", "week"), "Week of 02 Nov 2026");
  assert.equal(formatTrendPeriod("2026-11", "month"), "Nov 2026");
});

test("percentage change handles growth, decline and a zero baseline", () => {
  assert.equal(percentChange(150, 100), 50);
  assert.equal(percentChange(50, 100), -50);
  assert.equal(percentChange(0, 100), -100);
  assert.equal(percentChange(100, 0), null);
  assert.equal(percentChange(100, Number.NaN), null);
});

test("stored filter queries round-trip and ignore invalid data", () => {
  const filters = {
    ...EMPTY_REPORT_FILTERS,
    productId: 12,
    micron: 250,
    materialTypeId: 3,
    recipient: "Sharma Pet Store",
    channel: "wholesale" as const,
    userId: 7,
    paymentStatus: "partial" as const,
  };

  const query = reportFiltersQuery(filters);
  assert.deepEqual(parseStoredReportFilters(query), filters);
  assert.deepEqual(parseStoredReportFilters(""), EMPTY_REPORT_FILTERS);
  assert.deepEqual(parseStoredReportFilters(null), EMPTY_REPORT_FILTERS);
  assert.deepEqual(parseStoredReportFilters("product=not-a-number&status=bogus"), {
    ...EMPTY_REPORT_FILTERS,
  });
});

test("print links keep the report, range and filters", () => {
  const range = { from: "2026-01-01", to: "2026-01-31" };
  const filters = { ...EMPTY_REPORT_FILTERS, productId: 5, paymentStatus: "unpaid" as const };

  assert.equal(
    reportPrintHref("all", range, EMPTY_REPORT_FILTERS),
    "/reports/print?report=all&from=2026-01-01&to=2026-01-31",
  );
  assert.equal(
    reportPrintHref("trends", range, filters),
    "/reports/print?report=trends&from=2026-01-01&to=2026-01-31&product=5&status=unpaid",
  );
});

test("insight reports are unique and registered", () => {
  assert.equal(new Set(INSIGHT_REPORTS).size, INSIGHT_REPORTS.length);
  for (const name of INSIGHT_REPORTS) {
    assert.ok(REPORT_NAMES.includes(name));
    assert.ok(REPORT_LABELS[name]);
    assert.ok(REPORT_FILENAMES[name]);
  }
});
