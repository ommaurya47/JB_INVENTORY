import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/guard";
import { formatINR, formatNumber, piecesPerKg } from "@/lib/format";
import {
  getFinishedStock,
  getProductSummary,
  listCategories,
  listProducts,
} from "@/lib/services/product";
import { toggleProductAction } from "./actions";

export const metadata: Metadata = { title: "Products" };

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireUser();

  const params = await searchParams;
  const search = first(params.search).trim().slice(0, 100);
  const category = first(params.category).trim().slice(0, 60);
  const includeArchived = first(params.archived) === "1";
  const ok = first(params.ok);
  const error = first(params.error);

  const [products, categories, summary, finishedStock] = await Promise.all([
    listProducts({ search, category, includeArchived, limit: 200 }),
    listCategories(),
    getProductSummary(),
    getFinishedStock(),
  ]);

  const stockByKey = new Map(
    finishedStock.map((row) => [`${row.productId}-${row.micron}`, row.stockPieces]),
  );
  const finishedPieces = finishedStock.reduce((total, row) => total + row.stockPieces, 0);
  const hasFilters = Boolean(search || category || includeArchived);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
            Operations
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
            Products
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Your products, with a piece weight for each micron. Production uses these weights to
            calculate pieces automatically.
          </p>
        </div>
        <Link href="/products/new" className="btn-primary shrink-0">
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
          New product
        </Link>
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
          <p className="text-sm font-medium text-slate-500">Active products</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {summary.activeProducts}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {summary.totalProducts > summary.activeProducts
              ? `${summary.totalProducts - summary.activeProducts} archived`
              : "All products active"}
          </p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Micron sizes</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {summary.variants}
          </p>
          <p className="mt-1 text-xs text-slate-400">Piece weights configured</p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Categories</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {summary.categories}
          </p>
          <p className="mt-1 text-xs text-slate-400">Used to group products</p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Finished pieces</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {formatNumber(finishedPieces)}
          </p>
          <p className="mt-1 text-xs text-slate-400">Pieces in finished stock</p>
        </div>
      </section>

      <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
        <span className="font-medium">Finished stock counts produced minus dispatched pieces.</span>{" "}
        Products and prices are defined here; production adds pieces and dispatches remove them.
      </div>

      <form method="get" className="card p-4">
        <div className="grid gap-3 md:grid-cols-[1.6fr_1fr_auto_auto] md:items-center">
          <input
            name="search"
            defaultValue={search}
            placeholder="Search name, SKU, category…"
            className="field"
            aria-label="Search products"
          />
          <select name="category" defaultValue={category} className="field" aria-label="Category">
            <option value="">All categories</option>
            {categories.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 whitespace-nowrap px-1 text-sm text-slate-700">
            <input
              type="checkbox"
              name="archived"
              value="1"
              defaultChecked={includeArchived}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            Show archived
          </label>
          <div className="flex gap-2">
            <button type="submit" className="btn-secondary flex-1 md:flex-none">
              Filter
            </button>
            {hasFilters && (
              <Link href="/products" className="btn-secondary px-3" aria-label="Clear filters">
                Clear
              </Link>
            )}
          </div>
        </div>
      </form>

      {products.length === 0 ? (
        <section className="card px-6 py-14 text-center">
          <p className="text-sm font-medium text-slate-900">
            {hasFilters ? "No products match those filters." : "No products yet."}
          </p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
            {hasFilters
              ? "Try a different search or clear the filters."
              : "Create your first product and add the microns you make with their piece weights."}
          </p>
          {!hasFilters && (
            <Link href="/products/new" className="btn-primary mt-5">
              Create the first product
            </Link>
          )}
        </section>
      ) : (
        <div className="space-y-4">
          {products.map((product) => (
            <section key={product.id} className="card overflow-hidden">
              <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-slate-900">{product.name}</h2>
                    {!product.active && (
                      <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                        Archived
                      </span>
                    )}
                    {product.category && (
                      <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
                        {product.category}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {product.sku ? `SKU ${product.sku} · ` : ""}
                    {product.variants.length} micron{product.variants.length === 1 ? "" : "s"}
                    {product.lowStockPcs > 0
                      ? ` · low stock alert at ${formatNumber(product.lowStockPcs)} pcs`
                      : ""}
                  </p>
                  {product.notes && (
                    <p className="mt-1.5 max-w-2xl text-sm text-slate-600">{product.notes}</p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <Link
                    href={`/products/${product.id}/edit`}
                    className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  >
                    Edit
                  </Link>
                  <form action={toggleProductAction}>
                    <input type="hidden" name="id" value={product.id} />
                    <input type="hidden" name="active" value={product.active ? "false" : "true"} />
                    <button
                      type="submit"
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium ${
                        product.active
                          ? "text-rose-600 hover:bg-rose-50"
                          : "text-emerald-700 hover:bg-emerald-50"
                      }`}
                    >
                      {product.active ? "Archive" : "Restore"}
                    </button>
                  </form>
                </div>
              </div>

              {product.variants.length === 0 ? (
                <p className="px-5 py-6 text-sm text-slate-500">
                  No micron sizes yet.{" "}
                  <Link
                    href={`/products/${product.id}/edit`}
                    className="font-medium text-emerald-700 underline underline-offset-2"
                  >
                    Add one
                  </Link>
                  .
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <th className="px-5 py-2.5">Micron</th>
                        <th className="px-5 py-2.5 text-right">Piece weight</th>
                        <th className="px-5 py-2.5 text-right">Pieces / kg</th>
                        <th className="px-5 py-2.5 text-right">Sale price</th>
                        <th className="px-5 py-2.5 text-right">Wholesale</th>
                        <th className="px-5 py-2.5 text-right">In stock</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {product.variants.map((variant) => {
                        const stock = stockByKey.get(`${product.id}-${variant.micron}`) ?? 0;
                        return (
                          <tr key={variant.id} className="hover:bg-slate-50/60">
                            <td className="px-5 py-3">
                              <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                                {variant.micron} µm
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-5 py-3 text-right text-slate-700">
                              {formatNumber(variant.weightG)} g
                            </td>
                            <td className="whitespace-nowrap px-5 py-3 text-right font-medium text-slate-900">
                              {formatNumber(piecesPerKg(variant.weightG))}
                            </td>
                            <td className="whitespace-nowrap px-5 py-3 text-right text-slate-700">
                              {variant.salePrice !== null ? formatINR(variant.salePrice) : "—"}
                            </td>
                            <td className="whitespace-nowrap px-5 py-3 text-right text-slate-700">
                              {variant.wholesalePrice !== null
                                ? formatINR(variant.wholesalePrice)
                                : "—"}
                            </td>
                            <td className="whitespace-nowrap px-5 py-3 text-right">
                              <span className="font-semibold text-slate-900">
                                {formatNumber(stock)}
                              </span>
                              <span className="ml-1 text-xs text-slate-500">pcs</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      <p className="text-xs text-slate-500">
        Archiving hides a product from production and dispatch without deleting its history. Restore
        it any time using “Show archived”.
      </p>
    </div>
  );
}
