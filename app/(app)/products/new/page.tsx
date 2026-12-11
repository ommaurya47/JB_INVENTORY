import type { Metadata } from "next";
import Link from "next/link";
import { ProductForm } from "@/components/product-form";
import { requireUser } from "@/lib/auth/guard";
import { listCategories } from "@/lib/services/product";

export const metadata: Metadata = { title: "New product" };

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

export default async function NewProductPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireUser();

  const params = await searchParams;
  const ok = first(params.ok);
  const error = first(params.error);
  const categories = await listCategories();

  return (
    <div className="space-y-6">
      <header>
        <Link
          href="/products"
          className="text-sm font-medium text-emerald-700 hover:text-emerald-800"
        >
          ← Back to Products
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
          New product
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Add the microns you make and how much one piece weighs in each thickness.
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

      <ProductForm mode="create" categories={categories} />
    </div>
  );
}
