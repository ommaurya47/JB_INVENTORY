import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmSubmitButton } from "@/components/confirm-submit";
import { StatusBadge } from "@/components/status-badge";
import { requireUser } from "@/lib/auth/guard";
import { formatDate, formatINR, formatNumber } from "@/lib/format";
import { whatsappLink } from "@/lib/receipts";
import {
  getMaterialSummary,
  getReceiptPaymentSummary,
  listDuePaymentReminders,
  listMaterialTypes,
  listReceipts,
} from "@/lib/services/material";
import { deleteReceiptAction, markReminderAction } from "./actions";

export const metadata: Metadata = { title: "Material In" };

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

function positiveInt(value: string): number | undefined {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function isoDate(value: string): string | undefined {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

export default async function MaterialInPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireUser();
  const params = await searchParams;

  const search = first(params.search).trim().slice(0, 100);
  const typeId = positiveInt(first(params.type));
  const micron = positiveInt(first(params.micron));
  const from = isoDate(first(params.from));
  const to = isoDate(first(params.to));
  const ok = first(params.ok);
  const error = first(params.error);

  const [types, summary, receipts, money, reminders] = await Promise.all([
    listMaterialTypes(),
    getMaterialSummary(),
    listReceipts({ search, typeId, micron, from, to, limit: 100 }),
    getReceiptPaymentSummary(),
    listDuePaymentReminders(),
  ]);

  const hasFilters = Boolean(search || typeId || micron || from || to);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
            Operations
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
            Material In
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Record raw material receipts, GST, part-payments and payment reminders.
          </p>
        </div>
        <Link href="/material-in/new" className="btn-primary shrink-0">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
            <path d="M12 5v14M5 12h14" />
          </svg>
          New receipt
        </Link>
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

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Material in stock</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {summary.totalKg > 0 ? `${formatNumber(summary.totalKg)} kg` : "0 kg"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {summary.totalKg >= 1000 ? `= ${formatNumber(summary.totalKg / 1000)} ton` : "No receipts yet"}
          </p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Type / micron groups</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{summary.groups}</p>
          <p className="mt-1 text-xs text-slate-400">Separate stock lines</p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Estimated stock value</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {formatINR(summary.totalValue)}
          </p>
          <p className="mt-1 text-xs text-slate-400">From recorded rates</p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Receipts on record</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{summary.receipts}</p>
          <p className="mt-1 text-xs text-slate-400">
            {summary.lastReceipt ? `Last: ${formatDate(summary.lastReceipt)}` : "None yet"}
          </p>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Total billed (incl. GST)</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {formatINR(money.billed)}
          </p>
          <p className="mt-1 text-xs text-slate-400">Across {summary.receipts} receipts</p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Paid</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-emerald-700">
            {formatINR(money.paid)}
          </p>
          <p className="mt-1 text-xs text-slate-400">Recorded payments</p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Still to pay</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-rose-700">
            {formatINR(money.outstanding)}
          </p>
          <p className="mt-1 text-xs text-slate-400">Yet to pay suppliers</p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Overdue bills</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{money.overdue}</p>
          <p className="mt-1 text-xs text-slate-400">Past the due date and unpaid</p>
        </div>
      </section>

      {reminders.length > 0 && (
        <section className="card overflow-hidden border-amber-200">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50/70 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-amber-900">Payment reminders</h2>
              <p className="mt-0.5 text-xs text-amber-800">
                {reminders.length} bill{reminders.length === 1 ? "" : "s"} need a reminder today.
              </p>
            </div>
            <p className="text-xs text-amber-800">Marking one moves it to the next repeat date.</p>
          </div>
          <ul className="divide-y divide-amber-100">
            {reminders.map((reminder) => {
              const message = `Payment reminder: bill ${reminder.billNo} dated ${formatDate(
                reminder.receiptDate,
              )} still has ${formatINR(reminder.outstandingAmount)} to pay${
                reminder.dueDate ? `, due ${formatDate(reminder.dueDate)}` : ""
              }. Please arrange payment. - JB Inventory`;
              const link = whatsappLink(reminder.supplierPhone, message);

              return (
                <li
                  key={reminder.id}
                  className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {reminder.billNo} · {reminder.supplierName ?? "No supplier recorded"}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatINR(reminder.outstandingAmount)} still to pay · due{" "}
                      {reminder.dueDate ? formatDate(reminder.dueDate) : "—"} · next reminder{" "}
                      {reminder.nextReminderDate ? formatDate(reminder.nextReminderDate) : "—"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {link ? (
                      <a
                        href={link}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-secondary px-3 py-1.5 text-xs"
                      >
                        WhatsApp
                      </a>
                    ) : (
                      <span className="text-xs text-slate-400">No supplier phone</span>
                    )}
                    <Link
                      href={`/material-in/${reminder.id}/edit`}
                      className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                    >
                      Open
                    </Link>
                    <form action={markReminderAction}>
                      <input type="hidden" name="id" value={reminder.id} />
                      <button
                        type="submit"
                        className="rounded-md bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
                      >
                        Mark reminded
                      </button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <form method="get" className="card p-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_0.8fr_1fr_1fr_auto]">
          <input
            name="search"
            defaultValue={search}
            placeholder="Search bill, supplier, type…"
            className="field"
            aria-label="Search receipts"
          />
          <select name="type" defaultValue={typeId ?? ""} className="field" aria-label="Material type">
            <option value="">All types</option>
            {types.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </select>
          <input
            name="micron"
            type="number"
            min={1}
            defaultValue={micron ?? ""}
            placeholder="Micron"
            className="field"
            aria-label="Micron"
          />
          <input
            name="from"
            type="date"
            defaultValue={from ?? ""}
            className="field"
            aria-label="From date"
          />
          <input
            name="to"
            type="date"
            defaultValue={to ?? ""}
            className="field"
            aria-label="To date"
          />
          <div className="flex gap-2">
            <button type="submit" className="btn-secondary flex-1">
              Filter
            </button>
            {hasFilters && (
              <Link href="/material-in" className="btn-secondary px-3" aria-label="Clear filters">
                Clear
              </Link>
            )}
          </div>
        </div>
      </form>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Receipts {hasFilters ? "(filtered)" : ""}
          </h2>
          <p className="text-xs text-slate-500">
            Showing {receipts.length}
            {summary.receipts > receipts.length ? ` of ${summary.receipts}` : ""} · newest first
          </p>
        </div>

        {receipts.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-900">
              {hasFilters ? "No receipts match those filters." : "No material receipts yet."}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
              {hasFilters
                ? "Try clearing the filters or searching for a different bill number."
                : "Add your first receipt to start tracking raw material stock and payments."}
            </p>
            {!hasFilters && (
              <Link href="/material-in/new" className="btn-primary mt-5">
                Add the first receipt
              </Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Bill / supplier</th>
                  <th className="px-4 py-2.5">Material</th>
                  <th className="px-4 py-2.5 text-right">Weight</th>
                  <th className="px-4 py-2.5 text-right">Rolls</th>
                  <th className="hidden px-4 py-2.5 text-right md:table-cell">Rate / kg</th>
                  <th className="px-4 py-2.5 text-right">Total bill</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Still to pay</th>
                  <th className="hidden px-4 py-2.5 xl:table-cell">Added by</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {receipts.map((receipt) => (
                  <tr key={receipt.id} className="hover:bg-slate-50/60">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {formatDate(receipt.receiptDate)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-900">{receipt.billNo}</span>
                      <span className="block text-xs text-slate-400">
                        {receipt.supplierName ?? "No supplier recorded"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {receipt.materialType}
                      </span>
                      <span className="mt-1 block text-xs text-slate-400">{receipt.micron} micron</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <span className="font-medium text-slate-900">
                        {formatNumber(receipt.weightKg)} kg
                      </span>
                      {receipt.enteredUnit === "ton" && (
                        <span className="block text-xs text-slate-400">
                          entered {formatNumber(receipt.enteredWeight)} ton
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      {receipt.rollCount !== null ? (
                        <span className="font-medium text-slate-900">
                          {formatNumber(receipt.rollCount)}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="hidden whitespace-nowrap px-4 py-3 text-right text-slate-600 md:table-cell">
                      {receipt.ratePerKg !== null ? formatINR(receipt.ratePerKg) : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-slate-600">
                      {receipt.totalAmount !== null ? (
                        <>
                          <span className="font-medium text-slate-900">
                            {formatINR(receipt.totalAmount)}
                          </span>
                          <span className="block text-xs text-slate-400">
                            GST {receipt.gstPct}% · {formatINR(receipt.gstAmount)}
                          </span>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <StatusBadge status={receipt.status} />
                      <span className="mt-1 block text-xs text-slate-400">
                        {receipt.dueDate ? `Due ${formatDate(receipt.dueDate)}` : "No due date"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <span
                        className={
                          receipt.outstandingAmount > 0.005
                            ? "font-medium text-rose-700"
                            : "font-medium text-emerald-700"
                        }
                      >
                        {formatINR(receipt.outstandingAmount)}
                      </span>
                      {receipt.paidAmount > 0 && (
                        <span className="block text-xs text-slate-400">
                          paid {formatINR(receipt.paidAmount)}
                        </span>
                      )}
                    </td>
                    <td className="hidden whitespace-nowrap px-4 py-3 text-slate-500 xl:table-cell">
                      {receipt.createdByName ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          href={`/material-in/${receipt.id}/edit`}
                          className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        >
                          Edit
                        </Link>
                        <form action={deleteReceiptAction}>
                          <input type="hidden" name="id" value={receipt.id} />
                          <ConfirmSubmitButton
                            message={`Delete receipt ${receipt.billNo}? The stock will be reduced by ${formatNumber(receipt.weightKg)} kg and its payments will be removed.`}
                            className="rounded-md px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                          >
                            Delete
                          </ConfirmSubmitButton>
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
    </div>
  );
}
