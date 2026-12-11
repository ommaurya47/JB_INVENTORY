import type { Metadata } from "next";
import Link from "next/link";
import { DispatchForm } from "@/components/dispatch-form";
import { requireUser } from "@/lib/auth/guard";
import { todayISO } from "@/lib/format";
import { getFinishedStock, listProducts } from "@/lib/services/product";

export const metadata: Metadata = { title: "New dispatch" };

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

const stockKey = (productId: number, micron: number) => `${productId}:${micron}`;

export default async function NewDispatchPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireUser();

  const params = await searchParams;
  const ok = first(params.ok);
  const error = first(params.error);

  const [products, finished] = await Promise.all([
    listProducts({ limit: 500 }),
    getFinishedStock(),
  ]);

  const stockByKey = new Map(
    finished.map((line) => [stockKey(line.productId, line.micron), line.stockPieces]),
  );

  const dispatchable = products
    .map((product) => ({
      id: product.id,
      name: product.name,
      variants: product.variants
        .map((variant) => ({
          micron: variant.micron,
          weightG: variant.weightG,
          salePrice: variant.salePrice,
          wholesalePrice: variant.wholesalePrice,
          availablePieces: stockByKey.get(stockKey(product.id, variant.micron)) ?? 0,
        }))
        .filter((variant) => variant.availablePieces > 0),
    }))
    .filter((product) => product.variants.length > 0);

  const hasProducts = products.some((product) => product.variants.length > 0);
  const canDispatch = dispatchable.length > 0;

  return (
    <div className="space-y-6">
      <header>
        <Link
          href="/dispatch"
          className="text-sm font-medium text-emerald-700 hover:text-emerald-800"
        >
          ← Back to Dispatch
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
          New dispatch
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Record who received finished goods. The pieces leave stock as soon as you save.
        </p>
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

      {!canDispatch ? (
        <section className="card px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">Dispatch needs finished stock.</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            {hasProducts
              ? "Record production so there are finished pieces to dispatch."
              : "Create a product with at least one micron and piece weight first."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {hasProducts ? (
              <Link href="/production/new" className="btn-primary">
                Record production
              </Link>
            ) : (
              <Link href="/products/new" className="btn-primary">
                Create a product
              </Link>
            )}
            <Link href="/dispatch" className="btn-secondary">
              Back to dispatch
            </Link>
          </div>
        </section>
      ) : (
        <DispatchForm mode="create" products={dispatchable} today={todayISO()} />
      )}
    </div>
  );
}
