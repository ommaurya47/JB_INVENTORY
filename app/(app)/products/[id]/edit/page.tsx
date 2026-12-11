import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductForm } from "@/components/product-form";
import { requireUser } from "@/lib/auth/guard";
import { getProductById, listCategories } from "@/lib/services/product";

export const metadata: Metadata = { title: "Edit product" };

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

export default async function EditProductPage({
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

  const product = await getProductById(id);
  if (!product) notFound();

  const query = await searchParams;
  const ok = first(query.ok);
  const error = first(query.error);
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
          Edit product
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {product.name}
          {product.sku ? ` · SKU ${product.sku}` : ""} · {product.variants.length} micron
          {product.variants.length === 1 ? "" : "s"}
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

      <ProductForm
        mode="edit"
        categories={categories}
        initial={{
          id: product.id,
          name: product.name,
          sku: product.sku,
          category: product.category,
          notes: product.notes,
          lowStockPcs: product.lowStockPcs,
          active: product.active,
          variants: product.variants.map((variant) => ({
            micron: variant.micron,
            weightG: variant.weightG,
            salePrice: variant.salePrice,
            wholesalePrice: variant.wholesalePrice,
          })),
        }}
      />
    </div>
  );
}
