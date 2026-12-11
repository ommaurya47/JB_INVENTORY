import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MaterialTypeManager } from "@/components/material-type-manager";
import { ReceiptForm } from "@/components/receipt-form";
import { ReceiptPaymentPanel } from "@/components/receipt-payment-panel";
import { requireUser } from "@/lib/auth/guard";
import { todayISO } from "@/lib/format";
import {
  getReceiptById,
  listMaterialTypesWithUsage,
  listReceiptPayments,
  listSuppliers,
} from "@/lib/services/material";

export const metadata: Metadata = { title: "Edit receipt" };

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

export default async function EditReceiptPage({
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

  const receipt = await getReceiptById(id);
  if (!receipt) notFound();

  const query = await searchParams;
  const error = first(query.error);
  const ok = first(query.ok);

  const [allTypes, suppliers, payments] = await Promise.all([
    listMaterialTypesWithUsage(),
    listSuppliers(true),
    listReceiptPayments(id),
  ]);

  const formTypes = allTypes.filter(
    (type) => type.active || type.id === receipt.materialTypeId,
  );

  return (
    <div className="space-y-6">
      <header>
        <Link href="/material-in" className="text-sm font-medium text-emerald-700 hover:text-emerald-800">
          ← Back to Material In
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
          Edit receipt
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Bill {receipt.billNo} · {receipt.materialType} {receipt.micron} micron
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

      <ReceiptForm
        mode="edit"
        types={formTypes.map((type) => ({ id: type.id, name: type.name }))}
        suppliers={suppliers.map((supplier) => ({ id: supplier.id, name: supplier.name }))}
        today={todayISO()}
        initial={{
          id: receipt.id,
          receiptDate: receipt.receiptDate,
          billNo: receipt.billNo,
          supplierId: receipt.supplierId,
          materialTypeId: receipt.materialTypeId,
          micron: receipt.micron,
          enteredWeight: receipt.enteredWeight,
          enteredUnit: receipt.enteredUnit,
          rollCount: receipt.rollCount,
          ratePerKg: receipt.ratePerKg,
          baseAmount: receipt.baseAmount,
          gstPct: receipt.gstPct,
          dueDate: receipt.dueDate,
          reminderStartDays: receipt.reminderStartDays,
          reminderIntervalDays: receipt.reminderIntervalDays,
          notes: receipt.notes,
        }}
      />

      <ReceiptPaymentPanel receipt={receipt} payments={payments} />

      <MaterialTypeManager types={allTypes} returnTo={`/material-in/${receipt.id}/edit`} />
    </div>
  );
}
