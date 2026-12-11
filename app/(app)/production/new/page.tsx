import type { Metadata } from "next";
import Link from "next/link";
import { ProductionForm } from "@/components/production-form";
import { requireUser } from "@/lib/auth/guard";
import { todayISO } from "@/lib/format";
import { getMaterialStock } from "@/lib/services/material";
import { listProducts } from "@/lib/services/product";
import { getDefaultWastagePct } from "@/lib/services/production";

export const metadata: Metadata = { title: "New production" };

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

export default async function NewProductionPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireUser();

  const params = await searchParams;
  const ok = first(params.ok);
  const error = first(params.error);

  const [products, stock, defaultWastagePct] = await Promise.all([
    listProducts({ limit: 500 }),
    getMaterialStock(),
    getDefaultWastagePct(),
  ]);

  const producible = products.filter((product) => product.variants.length > 0);
  const availableStock = stock.filter((line) => line.stockKg > 0);
  const canProduce = producible.length > 0 && availableStock.length > 0;

  return (
    <div className="space-y-6">
      <header>
        <Link
          href="/production"
          className="text-sm font-medium text-emerald-700 hover:text-emerald-800"
        >
          ← Back to Production
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
          New production
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Enter the material used. The app calculates pieces live, then deducts the material.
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

      {!canProduce ? (
        <section className="card px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">Production needs stock and a product.</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            {producible.length === 0
              ? "Create a product with at least one micron and piece weight first."
              : "Record a material receipt so there is material to consume."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {producible.length === 0 ? (
              <Link href="/products/new" className="btn-primary">
                Create a product
              </Link>
            ) : (
              <Link href="/material-in/new" className="btn-primary">
                Record material
              </Link>
            )}
            <Link href="/production" className="btn-secondary">
              Back to production
            </Link>
          </div>
        </section>
      ) : (
        <ProductionForm
          mode="create"
          products={producible.map((product) => ({
            id: product.id,
            name: product.name,
            variants: product.variants.map((variant) => ({
              micron: variant.micron,
              weightG: variant.weightG,
            })),
          }))}
          stock={availableStock.map((line) => ({
            materialTypeId: line.materialTypeId,
            materialType: line.materialType,
            micron: line.micron,
            stockKg: line.stockKg,
          }))}
          defaultWastagePct={defaultWastagePct}
          today={todayISO()}
        />
      )}
    </div>
  );
}
