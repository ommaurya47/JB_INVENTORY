import type { Metadata } from "next";
import Link from "next/link";
import { Calculators } from "@/components/calculators";
import { requireUser } from "@/lib/auth/guard";
import { listProducts } from "@/lib/services/product";
import { getDefaultWastagePct } from "@/lib/services/production";

export const metadata: Metadata = { title: "Calculators" };

export default async function CalculatorsPage() {
  await requireUser();

  const [products, defaultWastagePct] = await Promise.all([
    listProducts({ limit: 500 }),
    getDefaultWastagePct(),
  ]);

  const calculatorProducts = products
    .filter((product) => product.variants.length > 0)
    .map((product) => ({
      id: product.id,
      name: product.name,
      variants: product.variants.map((variant) => ({
        micron: variant.micron,
        weightG: variant.weightG,
        salePrice: variant.salePrice,
        wholesalePrice: variant.wholesalePrice,
      })),
    }));

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
            Planning
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
            Calculators
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Production, time and cost estimates ported from the JB Plast desktop app. Use them to
            plan a run before you record it.
          </p>
        </div>
        <Link href="/production/new" className="btn-primary shrink-0">
          Record production
        </Link>
      </header>

      <Calculators products={calculatorProducts} defaultWastagePct={defaultWastagePct} />

      <p className="text-xs text-slate-500">
        Calculations are estimates. Saved production and dispatch records remain the source of truth
        for stock, material consumption and sales.
      </p>
    </div>
  );
}
