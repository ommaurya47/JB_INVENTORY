import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmSubmitButton } from "@/components/confirm-submit";
import { requireUser } from "@/lib/auth/guard";
import { formatDate, formatKg, formatNumber } from "@/lib/format";
import { listProducts } from "@/lib/services/product";
import { getProductionSummary, listProductions } from "@/lib/services/production";
import { deleteProductionAction } from "./actions";

export const metadata: Metadata = { title: "Production" };

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

function positiveInt(value: string): number | undefined {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function isoDate(value: string): string | undefined {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

const preciseNumber = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });

export default async function ProductionPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireUser();

  const params = await searchParams;
  const search = first(params.search).trim().slice(0, 100);
  const productId = positiveInt(first(params.product));
  const from = isoDate(first(params.from));
  const to = isoDate(first(params.to));
  const ok = first(params.ok);
  const error = first(params.error);

  const [summary, runs, products] = await Promise.all([
    getProductionSummary(),
    listProductions({ search, productId, from, to, limit: 100 }),
    listProducts({ includeArchived: true, limit: 500 }),
  ]);

  const hasFilters = Boolean(search || productId || from || to);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
            Operations
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
            Production
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Record what you made. Material is deducted and finished pieces are added automatically.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/calculators" className="btn-secondary shrink-0">
            Calculators
          </Link>
          <Link href="/production/new" className="btn-primary shrink-0">
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              aria-hidden
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            New production
          </Link>
        </div>
      </header>

      {ok && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800"
        >
          {ok.slice(0, 200)}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
        >
          {error.slice(0, 200)}
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Production runs</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {summary.runs}
          </p>
          <p className="mt-1 text-xs text-slate-400">All recorded runs</p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Pieces produced</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {formatNumber(summary.actualPieces)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {summary.actualPieces !== summary.calculatedPieces
              ? `${formatNumber(summary.calculatedPieces)} calculated before corrections`
              : "Matches the calculated output"}
          </p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Material used</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {formatKg(summary.materialKg)}
          </p>
          <p className="mt-1 text-xs text-slate-400">{formatNumber(summary.materialKg)} kg</p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Average wastage</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {formatNumber(summary.avgWastagePct)}%
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {formatNumber(summary.wastageKg)} kg runner scrap + rejects
          </p>
        </div>
      </section>

      <form method="get" className="card p-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_auto]">
          <input
            name="search"
            defaultValue={search}
            placeholder="Search product, material, notes…"
            className="field"
            aria-label="Search production"
          />
          <select
            name="product"
            defaultValue={productId ?? ""}
            className="field"
            aria-label="Product"
          >
            <option value="">All products</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name}
              </option>
            ))}
          </select>
          <input
            name="from"
            type="date"
            defaultValue={from ?? ""}
            className="field"
            aria-label="From date"
          />
          <input
            name="to"
            type="date"
            defaultValue={to ?? ""}
            className="field"
            aria-label="To date"
          />
          <div className="flex gap-2">
            <button type="submit" className="btn-secondary flex-1">
              Filter
            </button>
            {hasFilters && (
              <Link href="/production" className="btn-secondary px-3" aria-label="Clear filters">
                Clear
              </Link>
            )}
          </div>
        </div>
      </form>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Production runs {hasFilters ? "(filtered)" : ""}
          </h2>
          <p className="text-xs text-slate-500">
            Showing {runs.length}
            {summary.runs > runs.length ? ` of ${summary.runs}` : ""} · newest first
          </p>
        </div>

        {runs.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-900">
              {hasFilters ? "No production matches those filters." : "No production recorded yet."}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
              {hasFilters
                ? "Try a different search or clear the filters."
                : "Record a run to deduct material and add finished pieces to stock."}
            </p>
            {!hasFilters && (
              <Link href="/production/new" className="btn-primary mt-5">
                Record the first production
              </Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-4 py-2.5">Material used</th>
                  <th className="px-4 py-2.5 text-right">Wastage</th>
                  <th className="px-4 py-2.5 text-right">Calculated</th>
                  <th className="px-4 py-2.5 text-right">Actual</th>
                  <th className="hidden px-4 py-2.5 lg:table-cell">Added by</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {runs.map((run) => (
                  <tr key={run.id} className="hover:bg-slate-50/60">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {formatDate(run.productionDate)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-900">{run.productName}</span>
                      <span className="block text-xs text-slate-400">
                        {run.micron} µm · {formatNumber(run.pieceWeightG)} g per piece
                      </span>
                      {run.shotWeightG !== null && run.cavities !== null && (
                        <span className="block text-xs text-slate-400">
                          {formatNumber(run.shotWeightG)} g shot · {formatNumber(run.cavities)}{" "}
                          cavities
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-slate-700">
                        {run.materialType} · {run.materialMicron} µm
                      </span>
                      <span className="block text-xs text-slate-400">
                        {formatNumber(run.materialWeightKg)} kg
                        {run.enteredUnit === "ton"
                          ? ` · entered ${formatNumber(run.enteredWeight)} ton`
                          : ""}
                        {run.shotWeightG !== null && run.leftoverMaterialKg > 0
                          ? ` · ${preciseNumber.format(run.leftoverMaterialKg)} kg leftover`
                          : ""}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-slate-600">
                      {formatNumber(
                        run.materialWeightKg > 0
                          ? (run.calculatedWastageKg / run.materialWeightKg) * 100
                          : 0,
                      )}
                      %
                      <span className="block text-xs text-slate-400">
                        {preciseNumber.format(run.calculatedWastageKg)} kg
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-slate-500">
                      {formatNumber(run.calculatedPieces)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <span className="font-semibold text-slate-900">
                        {formatNumber(run.actualPieces)}
                      </span>
                      {run.actualPieces !== run.calculatedPieces && (
                        <span className="ml-1 text-xs font-medium text-amber-600">edited</span>
                      )}
                    </td>
                    <td className="hidden whitespace-nowrap px-4 py-3 text-slate-500 lg:table-cell">
                      {run.createdByName ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          href={`/production/${run.id}/edit`}
                          className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        >
                          Edit
                        </Link>
                        <form action={deleteProductionAction}>
                          <input type="hidden" name="id" value={run.id} />
                          <ConfirmSubmitButton
                            message={`Delete this production run? ${formatNumber(run.materialWeightKg)} kg of ${run.materialType} will return to stock and ${formatNumber(run.actualPieces)} finished pieces will be removed.`}
                            className="rounded-md px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                          >
                            Delete
                          </ConfirmSubmitButton>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="text-xs text-slate-500">
        With a sheet / shot weight and cavities, calculated pieces use whole shots exactly like the
        Material plan calculator: runner scrap and leftover material are reported separately.
        Without them, the piece-weight formula is used. Actual pieces can be corrected per run and
        are what finished stock uses.
      </p>
    </div>
  );
}
