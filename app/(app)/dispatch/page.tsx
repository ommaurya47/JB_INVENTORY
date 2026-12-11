import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmSubmitButton } from "@/components/confirm-submit";
import { DISPATCH_STATUS_LABELS, StatusBadge } from "@/components/status-badge";
import { requireUser } from "@/lib/auth/guard";
import { formatDate, formatINR, formatNumber } from "@/lib/format";
import {
  getDispatchSummary,
  listDispatches,
  listDueDispatchReminders,
} from "@/lib/services/dispatch";
import { listProducts } from "@/lib/services/product";
import { deleteDispatchAction, markReminderAction } from "./actions";

export const metadata: Metadata = { title: "Dispatch" };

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

function channelLabel(channel: "sale" | "wholesale"): string {
  return channel === "sale" ? "Sale" : "Wholesale";
}

export default async function DispatchPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireUser();

  const params = await searchParams;
  const search = first(params.search).trim().slice(0, 100);
  const productId = positiveInt(first(params.product));
  const rawChannel = first(params.channel);
  const channel =
    rawChannel === "sale" || rawChannel === "wholesale" ? rawChannel : undefined;
  const from = isoDate(first(params.from));
  const to = isoDate(first(params.to));
  const ok = first(params.ok);
  const error = first(params.error);

  const [summary, dispatches, products, reminders] = await Promise.all([
    getDispatchSummary(),
    listDispatches({ search, productId, channel, from, to, limit: 100 }),
    listProducts({ includeArchived: true, limit: 500 }),
    listDueDispatchReminders(),
  ]);

  const hasFilters = Boolean(search || productId || channel || from || to);
  const averageRate = summary.pieces > 0 ? summary.amount / summary.pieces : 0;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
            Operations
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
            Dispatch
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Record finished goods going out by sale or wholesale. Stock is deducted immediately.
          </p>
        </div>
        <Link href="/dispatch/new" className="btn-primary shrink-0">
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            aria-hidden
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          New dispatch
        </Link>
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

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Dispatches</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {summary.dispatches}
          </p>
          <p className="mt-1 text-xs text-slate-400">All recorded dispatches</p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Pieces dispatched</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {formatNumber(summary.pieces)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {formatNumber(summary.salePieces)} sale · {formatNumber(summary.wholesalePieces)} wholesale
          </p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Sales value</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {formatINR(summary.amount)}
          </p>
          <p className="mt-1 text-xs text-slate-400">Total bill including GST</p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Average per piece</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {averageRate > 0 ? formatINR(averageRate) : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-400">Across all dispatches</p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Still to receive</p>
          <p
            className={`mt-2 text-2xl font-semibold tracking-tight ${
              summary.outstanding > 0.005 ? "text-rose-700" : "text-slate-900"
            }`}
          >
            {formatINR(summary.outstanding)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {formatINR(summary.paid)} received
            {summary.overdue > 0
              ? ` · ${summary.overdue} overdue`
              : ""}
          </p>
        </div>
      </section>

      {reminders.length > 0 && (
        <section className="card overflow-hidden border-amber-200">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50/70 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-amber-900">Payment reminders</h2>
              <p className="mt-0.5 text-xs text-amber-800">
                {reminders.length} dispatch{reminders.length === 1 ? "" : "es"} need a payment
                reminder today.
              </p>
            </div>
            <p className="text-xs text-amber-800">Marking one moves it to the next repeat date.</p>
          </div>
          <ul className="divide-y divide-amber-100">
            {reminders.map((reminder) => (
              <li
                key={reminder.id}
                className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    {reminder.recipient} · {reminder.productName} {reminder.micron} µm
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatINR(reminder.outstandingAmount)} still to receive · due{" "}
                    {reminder.dueDate ? formatDate(reminder.dueDate) : "—"} · next reminder{" "}
                    {reminder.nextReminderDate ? formatDate(reminder.nextReminderDate) : "—"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/dispatch/${reminder.id}/edit`}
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
            ))}
          </ul>
        </section>
      )}

      <form method="get" className="card p-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_0.8fr_1fr_1fr_auto]">
          <input
            name="search"
            defaultValue={search}
            placeholder="Search recipient, product, notes…"
            className="field"
            aria-label="Search dispatch"
          />
          <select
            name="product"
            defaultValue={productId ?? ""}
            className="field"
            aria-label="Product"
          >
            <option value="">All products</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name}
              </option>
            ))}
          </select>
          <select
            name="channel"
            defaultValue={channel ?? ""}
            className="field"
            aria-label="Channel"
          >
            <option value="">All channels</option>
            <option value="sale">Sale</option>
            <option value="wholesale">Wholesale</option>
          </select>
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
              <Link href="/dispatch" className="btn-secondary px-3" aria-label="Clear filters">
                Clear
              </Link>
            )}
          </div>
        </div>
      </form>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Dispatches {hasFilters ? "(filtered)" : ""}
          </h2>
          <p className="text-xs text-slate-500">
            Showing {dispatches.length}
            {summary.dispatches > dispatches.length ? ` of ${summary.dispatches}` : ""} · newest first
          </p>
        </div>

        {dispatches.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-900">
              {hasFilters ? "No dispatches match those filters." : "No dispatches recorded yet."}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
              {hasFilters
                ? "Try a different search or clear the filters."
                : "Record a dispatch to remove finished pieces from stock."}
            </p>
            {!hasFilters && (
              <Link href="/dispatch/new" className="btn-primary mt-5">
                Record the first dispatch
              </Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1180px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Recipient</th>
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-4 py-2.5">Channel</th>
                  <th className="px-4 py-2.5 text-right">Quantity</th>
                  <th className="px-4 py-2.5 text-right">Boxes</th>
                  <th className="px-4 py-2.5 text-right">Rate</th>
                  <th className="px-4 py-2.5 text-right">Total bill</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="hidden px-4 py-2.5 lg:table-cell">Added by</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dispatches.map((dispatch) => (
                  <tr key={dispatch.id} className="hover:bg-slate-50/60">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {formatDate(dispatch.dispatchDate)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-900">{dispatch.recipient}</span>
                      {dispatch.recipientGstNo && (
                        <span className="block max-w-[240px] truncate font-mono text-xs text-slate-500">
                          GST {dispatch.recipientGstNo}
                        </span>
                      )}
                      {dispatch.recipientAddress && (
                        <span
                          className="block max-w-[240px] truncate text-xs text-slate-400"
                          title={dispatch.recipientAddress}
                        >
                          {dispatch.recipientAddress}
                        </span>
                      )}
                      {dispatch.notes && (
                        <span className="block max-w-[220px] truncate text-xs text-slate-400">
                          {dispatch.notes}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-slate-700">{dispatch.productName}</span>
                      <span className="block text-xs text-slate-400">{dispatch.micron} µm</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
                          dispatch.channel === "sale"
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                            : "bg-sky-50 text-sky-700 ring-sky-200"
                        }`}
                      >
                        {channelLabel(dispatch.channel)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-slate-900">
                      {formatNumber(dispatch.quantity)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-slate-600">
                      {dispatch.boxCount !== null ? formatNumber(dispatch.boxCount) : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-slate-600">
                      {dispatch.ratePerPiece !== null ? formatINR(dispatch.ratePerPiece) : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      {dispatch.amount !== null ? (
                        <>
                          <span className="font-medium text-slate-900">
                            {formatINR(dispatch.amount)}
                          </span>
                          <span className="block text-xs text-slate-400">
                            Base {formatINR(dispatch.baseAmount ?? 0)} · GST {dispatch.gstPct}%
                          </span>
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <StatusBadge
                        status={dispatch.status}
                        labels={DISPATCH_STATUS_LABELS}
                      />
                    </td>
                    <td className="hidden whitespace-nowrap px-4 py-3 text-slate-500 lg:table-cell">
                      {dispatch.createdByName ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          href={`/dispatch/${dispatch.id}/edit`}
                          className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        >
                          Edit
                        </Link>
                        <form action={deleteDispatchAction}>
                          <input type="hidden" name="id" value={dispatch.id} />
                          <ConfirmSubmitButton
                            message={`Delete this dispatch? ${formatNumber(dispatch.quantity)} pieces of ${dispatch.productName} ${dispatch.micron} µm will return to finished stock.`}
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

      <p className="text-xs text-slate-500">
        Dispatch removes pieces from finished stock. A dispatch cannot be larger than the stock
        produced for that product and micron.
      </p>
    </div>
  );
}
