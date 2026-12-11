import {
  columnAlignment,
  formatReportCell,
  hasTotals,
  type ReportCell,
  type ReportColumnKind,
  type ReportTable,
} from "@/lib/report-model";

function cellClass(index: number, kind: ReportColumnKind): string {
  const align = kind === "text" ? "" : "text-right";

  if (index === 0) {
    return `px-5 py-3 ${align} font-medium text-slate-900`;
  }

  if (kind === "money") return `px-5 py-3 ${align} text-slate-700`;
  if (kind === "date") return `px-5 py-3 ${align} whitespace-nowrap text-xs text-slate-500`;

  return `px-5 py-3 ${align} text-slate-600`;
}

function totalValue(value: ReportCell, kind: ReportColumnKind): string {
  if (value === null || value === undefined || value === "") return "";
  return formatReportCell(value, kind);
}

export function ReportTableView({ table }: { table: ReportTable }) {
  if (table.rows.length === 0) {
    return (
      <div className="px-6 py-10 text-center">
        <p className="text-sm font-medium text-slate-900">
          {table.emptyMessage ?? "No records in this range."}
        </p>
        <p className="mt-1 text-sm text-slate-500">
          Try a wider date range or record the missing entry.
        </p>
      </div>
    );
  }

  const minWidth = Math.max(560, table.columns.length * 108);

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" style={{ minWidth }}>
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            {table.columns.map((column) => (
              <th
                key={column.key}
                className={`px-5 py-2.5 ${
                  columnAlignment(column) === "right" ? "text-right" : ""
                }`}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {table.rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="hover:bg-slate-50/60">
              {table.columns.map((column, columnIndex) => (
                <td key={column.key} className={cellClass(columnIndex, column.kind)}>
                  {formatReportCell(row[columnIndex] ?? null, column.kind)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {hasTotals(table) && table.totals && (
          <tfoot>
            <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold text-slate-900">
              {table.columns.map((column, columnIndex) => (
                <td
                  key={column.key}
                  className={`px-5 py-3 ${
                    columnAlignment(column) === "right" ? "text-right" : ""
                  }`}
                >
                  {columnIndex === 0 && !table.totals?.[0] ? "Total" : totalValue(table.totals?.[columnIndex] ?? null, column.kind)}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
