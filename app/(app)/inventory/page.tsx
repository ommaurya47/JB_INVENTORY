import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/guard";
import { formatDate, formatINR, formatKg, formatNumber, piecesPerKg } from "@/lib/format";
import { getMaterialStock, getMaterialSummary } from "@/lib/services/material";
import { getFinishedStock } from "@/lib/services/product";

export const metadata: Metadata = { title: "Inventory" };

export default async function InventoryPage() {
  await requireUser();

  const [stock, summary, finished] = await Promise.all([
    getMaterialStock(),
    getMaterialSummary(),
    getFinishedStock(),
  ]);

  const finishedPieces = finished.reduce((total, row) => total + row.stockPieces, 0);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
            Overview
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
            Inventory
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Raw material and finished goods, live. Material is grouped by type and micron; finished
            pieces are grouped by product and micron.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/products" className="btn-secondary shrink-0">
            Products
          </Link>
          <Link href="/material-in/new" className="btn-primary shrink-0">
            Add material
          </Link>
        </div>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Total material</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {formatKg(summary.totalKg)}
          </p>
          <p className="mt-1 text-xs text-slate-400">{formatNumber(summary.totalKg)} kg</p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Stock lines</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{summary.groups}</p>
          <p className="mt-1 text-xs text-slate-400">Type + micron combinations</p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Estimated value</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {formatINR(summary.totalValue)}
          </p>
          <p className="mt-1 text-xs text-slate-400">Based on recorded rates</p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Finished pieces</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {formatNumber(finishedPieces)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {finished.length > 0
              ? `${finished.length} product/micron lines · produced pieces counted`
              : "Create a product to get started"}
          </p>
        </div>
      </section>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">Raw material stock</h2>
          <p className="text-xs text-slate-500">Live · updates on every receipt</p>
        </div>

        {stock.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-900">Nothing in stock yet.</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
              Record a material receipt and the type/micron stock line will appear here.
            </p>
            <Link href="/material-in/new" className="btn-primary mt-5">
              Add the first receipt
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-2.5">Material type</th>
                  <th className="px-5 py-2.5 text-right">Micron</th>
                  <th className="px-5 py-2.5 text-right">In stock</th>
                  <th className="px-5 py-2.5 text-right">Tons</th>
                  <th className="px-5 py-2.5 text-right">Value</th>
                  <th className="px-5 py-2.5 text-right">Receipts</th>
                  <th className="px-5 py-2.5 text-right">Last receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stock.map((row) => (
                  <tr key={`${row.materialTypeId}-${row.micron}`} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3">
                      <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                        {row.materialType}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right font-medium text-slate-900">{row.micron}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      <span className="font-semibold text-slate-900">{formatNumber(row.stockKg)}</span>
                      <span className="ml-1 text-xs text-slate-500">kg</span>
                    </td>
                    <td className="px-5 py-3 text-right text-slate-600">
                      {formatNumber(row.stockKg / 1000)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right text-slate-600">
                      {formatINR(row.valueInr)}
                    </td>
                    <td className="px-5 py-3 text-right text-slate-600">{row.receiptCount}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-right text-slate-500">
                      {row.lastReceipt ? formatDate(row.lastReceipt) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50/70 text-sm font-semibold text-slate-900">
                  <td className="px-5 py-3" colSpan={2}>
                    Total
                  </td>
                  <td className="px-5 py-3 text-right">{formatNumber(summary.totalKg)} kg</td>
                  <td className="px-5 py-3 text-right">
                    {formatNumber(summary.totalKg / 1000)}
                  </td>
                  <td className="px-5 py-3 text-right">{formatINR(summary.totalValue)}</td>
                  <td className="px-5 py-3 text-right">{summary.receipts}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">Finished goods stock</h2>
          <p className="text-xs text-slate-500">
            {finished.length > 0
              ? `${finished.length} product/micron lines · ${formatNumber(finishedPieces)} pcs`
              : "Live · updates on production and dispatch"}
          </p>
        </div>

        {finished.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-900">No products configured yet.</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
              Create products with their micron piece weights. Finished pieces appear here as soon
              as production is recorded.
            </p>
            <Link href="/products/new" className="btn-primary mt-5">
              Create a product
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-2.5">Product</th>
                  <th className="px-5 py-2.5 text-right">Micron</th>
                  <th className="px-5 py-2.5 text-right">Piece weight</th>
                  <th className="px-5 py-2.5 text-right">Pieces / kg</th>
                  <th className="px-5 py-2.5 text-right">Sale price</th>
                  <th className="px-5 py-2.5 text-right">In stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {finished.map((row) => (
                  <tr key={`${row.productId}-${row.micron}`} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3 font-medium text-slate-900">{row.productName}</td>
                    <td className="px-5 py-3 text-right">
                      <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        {row.micron} µm
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right text-slate-600">
                      {formatNumber(row.weightG)} g
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right text-slate-600">
                      {formatNumber(piecesPerKg(row.weightG))}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right text-slate-600">
                      {row.salePrice !== null ? formatINR(row.salePrice) : "—"}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      <span className="font-semibold text-slate-900">
                        {formatNumber(row.stockPieces)}
                      </span>
                      <span className="ml-1 text-xs text-slate-500">pcs</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-sm">
        <span className="font-medium text-slate-900">How stock works:</span> recording production
        adds finished pieces above and deducts the material used from raw-material stock. Dispatch
        removes finished pieces. Both tables always show what is physically available.
      </div>
    </div>
  );
}
