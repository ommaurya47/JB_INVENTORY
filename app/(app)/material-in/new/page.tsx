import type { Metadata } from "next";
import Link from "next/link";
import { MaterialTypeManager } from "@/components/material-type-manager";
import { ReceiptForm } from "@/components/receipt-form";
import { requireUser } from "@/lib/auth/guard";
import { todayISO } from "@/lib/format";
import { listMaterialTypesWithUsage, listSuppliers } from "@/lib/services/material";

export const metadata: Metadata = { title: "New material receipt" };

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

export default async function NewReceiptPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireUser();
  const params = await searchParams;
  const ok = first(params.ok);
  const error = first(params.error);
  const requestedType = Number(first(params.type));
  const defaultTypeId =
    Number.isInteger(requestedType) && requestedType > 0 ? requestedType : undefined;

  const [allTypes, suppliers] = await Promise.all([
    listMaterialTypesWithUsage(),
    listSuppliers(),
  ]);
  const types = allTypes.filter((type) => type.active);
  const suggestedTypeId =
    defaultTypeId && types.some((type) => type.id === defaultTypeId)
      ? defaultTypeId
      : undefined;
  const returnTo = suggestedTypeId
    ? `/material-in/new?type=${suggestedTypeId}`
    : "/material-in/new";

  return (
    <div className="space-y-6">
      <header>
        <Link href="/material-in" className="text-sm font-medium text-emerald-700 hover:text-emerald-800">
          ← Back to Material In
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
          New material receipt
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Enter what arrived. The stock line is grouped by material type and micron.
        </p>
      </header>

      {ok && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800">
          {ok.slice(0, 200)}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
          {error.slice(0, 200)}
        </div>
      )}

      {types.length === 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Add at least one material type before saving a receipt.
        </div>
      )}

      <ReceiptForm
        mode="create"
        types={types.map((type) => ({ id: type.id, name: type.name }))}
        suppliers={suppliers.map((supplier) => ({ id: supplier.id, name: supplier.name }))}
        today={todayISO()}
        defaultTypeId={suggestedTypeId}
      />

      <MaterialTypeManager types={allTypes} returnTo={returnTo} />
    </div>
  );
}
