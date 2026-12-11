import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/guard";
import { GST_NO_EXAMPLE, GST_NO_HINT } from "@/lib/gst";
import { listSuppliers } from "@/lib/services/material";
import { saveSupplierAction, toggleSupplierAction } from "./actions";

export const metadata: Metadata = { title: "Suppliers" };

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

export default async function SuppliersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireUser();
  const params = await searchParams;

  const ok = first(params.ok);
  const error = first(params.error);
  const editId = Number(first(params.edit));
  const suppliers = await listSuppliers(true);
  const editing =
    Number.isInteger(editId) && editId > 0
      ? suppliers.find((supplier) => supplier.id === editId)
      : undefined;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
          Operations
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
          Suppliers
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Who you buy material from. Suppliers are optional on a receipt but useful for reports.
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

      <section id="supplier-form" className="card p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {editing ? `Edit ${editing.name}` : "Add a supplier"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {editing
                ? "Update the details and save, or cancel to keep them unchanged."
                : "Only the name is required."}
            </p>
          </div>
          {editing && (
            <Link href="/suppliers" className="text-xs font-medium text-slate-500 hover:text-slate-800">
              Cancel edit
            </Link>
          )}
        </div>

        <form action={saveSupplierAction} className="mt-5 grid gap-4 md:grid-cols-2">
          {editing && <input type="hidden" name="id" value={editing.id} />}

          <div>
            <label htmlFor="name" className="label">
              Supplier name
            </label>
            <input
              id="name"
              name="name"
              type="text"
              required
              maxLength={120}
              defaultValue={editing?.name ?? ""}
              placeholder="e.g. Shree PET Traders"
              className="field mt-1.5"
            />
          </div>

          <div>
            <label htmlFor="phone" className="label">
              Phone <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="phone"
              name="phone"
              type="tel"
              maxLength={50}
              defaultValue={editing?.phone ?? ""}
              placeholder="+91 98765 43210"
              className="field mt-1.5"
            />
          </div>

          <div>
            <label htmlFor="gstNo" className="label">
              GST No <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="gstNo"
              name="gstNo"
              type="text"
              maxLength={20}
              defaultValue={editing?.gstNo ?? ""}
              placeholder={GST_NO_EXAMPLE}
              autoCapitalize="characters"
              spellCheck={false}
              className="field mt-1.5 font-mono uppercase"
            />
            <p className="mt-1 text-xs text-slate-500">{GST_NO_HINT}.</p>
          </div>

          <div>
            <label htmlFor="email" className="label">
              Email <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="email"
              name="email"
              type="email"
              maxLength={200}
              defaultValue={editing?.email ?? ""}
              placeholder="accounts@supplier.com"
              className="field mt-1.5"
            />
          </div>

          <div>
            <label htmlFor="address" className="label">
              Address <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="address"
              name="address"
              type="text"
              maxLength={500}
              defaultValue={editing?.address ?? ""}
              placeholder="City, state"
              className="field mt-1.5"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="notes" className="label">
              Notes <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              id="notes"
              name="notes"
              rows={2}
              maxLength={1000}
              defaultValue={editing?.notes ?? ""}
              placeholder="Payment terms, quality notes…"
              className="field mt-1.5"
            />
          </div>

          <div className="flex items-center gap-3 md:col-span-2">
            <button type="submit" className="btn-primary">
              {editing ? "Save changes" : "Add supplier"}
            </button>
            {editing && (
              <Link href="/suppliers" className="btn-secondary">
                Cancel
              </Link>
            )}
          </div>
        </form>
      </section>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">All suppliers</h2>
          <p className="text-xs text-slate-500">{suppliers.length} total</p>
        </div>

        {suppliers.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-900">No suppliers yet.</p>
            <p className="mt-1 text-sm text-slate-500">
              Use the form above to add your first supplier.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2.5">Name</th>
                  <th className="px-4 py-2.5">Contact</th>
                  <th className="px-4 py-2.5">GST No</th>
                  <th className="px-4 py-2.5 text-right">Receipts</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {suppliers.map((supplier) => (
                  <tr key={supplier.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-900">{supplier.name}</span>
                      {supplier.address && (
                        <span className="block text-xs text-slate-400">{supplier.address}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {supplier.phone ?? "—"}
                      {supplier.email && (
                        <span className="block text-xs text-slate-400">{supplier.email}</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600">
                      {supplier.gstNo ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">{supplier.receiptCount}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                          supplier.active
                            ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {supplier.active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          href={`/suppliers?edit=${supplier.id}#supplier-form`}
                          className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        >
                          Edit
                        </Link>
                        <form action={toggleSupplierAction}>
                          <input type="hidden" name="id" value={supplier.id} />
                          <input type="hidden" name="active" value={supplier.active ? "false" : "true"} />
                          <button
                            type="submit"
                            className={`rounded-md px-2.5 py-1.5 text-xs font-medium ${
                              supplier.active
                                ? "text-rose-600 hover:bg-rose-50"
                                : "text-emerald-700 hover:bg-emerald-50"
                            }`}
                          >
                            {supplier.active ? "Deactivate" : "Activate"}
                          </button>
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
        Deactivated suppliers stay on past receipts and disappear from the receipt dropdown. They
        are never deleted, so history stays intact.
      </p>
    </div>
  );
}
