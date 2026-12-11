import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductionForm } from "@/components/production-form";
import { requireUser } from "@/lib/auth/guard";
import { todayISO } from "@/lib/format";
import { getMaterialStock } from "@/lib/services/material";
import { listProducts } from "@/lib/services/product";
import {
  getDefaultWastagePct,
  getProductionById,
} from "@/lib/services/production";

export const metadata: Metadata = { title: "Edit production" };

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

export default async function EditProductionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  await requireUser();

  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const run = await getProductionById(id);
  if (!run) notFound();

  const query = await searchParams;
  const ok = first(query.ok);
  const error = first(query.error);

  const [products, stock, defaultWastagePct] = await Promise.all([
    listProducts({ includeArchived: true, limit: 500 }),
    getMaterialStock(),
    getDefaultWastagePct(),
  ]);

  const stockOptions = stock.map((line) => ({
    materialTypeId: line.materialTypeId,
    materialType: line.materialType,
    micron: line.micron,
    stockKg: line.stockKg,
  }));

  // Keep this run's own line selectable even if its stock is fully consumed.
  if (
    !stockOptions.some(
      (line) =>
        line.materialTypeId === run.materialTypeId && line.micron === run.materialMicron,
    )
  ) {
    stockOptions.push({
      materialTypeId: run.materialTypeId,
      materialType: run.materialType,
      micron: run.materialMicron,
      stockKg: 0,
    });
  }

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
          Edit production
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {run.productName} · {run.micron} µm · {run.materialType} {run.materialMicron} µm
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

      <ProductionForm
        mode="edit"
        products={products
          .filter((product) => product.variants.length > 0)
          .map((product) => ({
            id: product.id,
            name: product.name,
            variants: product.variants.map((variant) => ({
              micron: variant.micron,
              weightG: variant.weightG,
            })),
          }))}
        stock={stockOptions}
        defaultWastagePct={defaultWastagePct}
        today={todayISO()}
        initial={{
          id: run.id,
          productionDate: run.productionDate,
          productId: run.productId,
          micron: run.micron,
          materialTypeId: run.materialTypeId,
          materialMicron: run.materialMicron,
          enteredWeight: run.enteredWeight,
          enteredUnit: run.enteredUnit,
          wastagePct: run.wastagePct,
          shotWeightG: run.shotWeightG,
          cavities: run.cavities,
          actualPieces: run.actualPieces,
          notes: run.notes,
        }}
      />
    </div>
  );
}
