import assert from "node:assert/strict";
import test from "node:test";
import {
  buildTotals,
  columnAlignment,
  columnNumberFormat,
  formatReportCell,
  safeSheetName,
  type ReportColumn,
} from "../lib/report-model";

const columns: ReportColumn[] = [
  { key: "name", label: "Name", kind: "text" },
  { key: "qty", label: "Quantity", kind: "integer" },
  { key: "kg", label: "Weight", kind: "kg" },
  { key: "amount", label: "Amount", kind: "money" },
  { key: "pct", label: "Share", kind: "percent" },
];

test("totals sum numeric columns and skip text and percentages", () => {
  const rows = [
    ["A", 2, 10.5, 100, 25],
    ["B", 3, 4.5, 250, 50],
  ];

  assert.deepEqual(buildTotals(columns, rows), ["Total", 5, 15, 350, null]);
});

test("the totals label is only added for a text first column", () => {
  const numericFirst: ReportColumn[] = [
    { key: "micron", label: "Micron", kind: "integer" },
    { key: "runs", label: "Runs", kind: "integer" },
  ];

  assert.deepEqual(buildTotals(numericFirst, [[200, 1]]), [200, 1]);
});

test("totals accept recalculated overrides", () => {
  const rows = [["A", 2, 10.5, 100, 25]];

  assert.deepEqual(buildTotals(columns, rows, { pct: 33.33 }), [
    "Total",
    2,
    10.5,
    100,
    33.33,
  ]);
});

test("number formats match the column kind", () => {
  assert.equal(columnNumberFormat("integer"), "#,##0");
  assert.equal(columnNumberFormat("kg"), "#,##0.000");
  assert.equal(columnNumberFormat("money"), '"₹"#,##0.00');
  assert.equal(columnNumberFormat("percent"), '0.00"%"');
  assert.equal(columnNumberFormat("date"), "dd-mm-yyyy");
  assert.equal(columnNumberFormat("text"), undefined);
});

test("numeric columns align right and text aligns left", () => {
  assert.equal(columnAlignment(columns[0]), "left");
  assert.equal(columnAlignment(columns[1]), "right");
  assert.equal(columnAlignment(columns[3]), "right");
});

test("display formatting includes units and handles empty values", () => {
  assert.equal(formatReportCell(12500, "money"), "₹12,500");
  assert.equal(formatReportCell(12.5, "percent"), "12.5%");
  assert.equal(formatReportCell(3.25, "kg"), "3.25 kg");
  assert.equal(formatReportCell(1234, "integer"), "1,234");
  assert.equal(formatReportCell(null, "text"), "—");
  assert.equal(formatReportCell("2026-11-04", "date"), "04 Nov 2026");
  // Register totals use a label in the date column.
  assert.equal(formatReportCell("Total", "date"), "Total");
});

test("sheet names are safe, short and unique", () => {
  const used = new Set<string>();

  assert.equal(safeSheetName("Sales / by * product", used), "Sales by product");
  assert.equal(safeSheetName("Sales by product", used), "Sales by product (2)");

  const long = "A".repeat(40);
  assert.equal(safeSheetName(long, used).length, 31);
});
