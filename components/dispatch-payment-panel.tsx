import {
  addDispatchPaymentAction,
  deleteDispatchPaymentAction,
} from "@/app/(app)/dispatch/actions";
import { ConfirmSubmitButton } from "@/components/confirm-submit";
import { DISPATCH_STATUS_LABELS, StatusBadge } from "@/components/status-badge";
import { formatDate, formatINR, todayISO } from "@/lib/format";
import { PAYMENT_METHODS, paymentMethodLabel } from "@/lib/receipts";
import type { DispatchPayment, DispatchRow } from "@/lib/services/dispatch";

type Props = {
  dispatch: DispatchRow;
  payments: DispatchPayment[];
};

export function DispatchPaymentPanel({ dispatch, payments }: Props) {
  const returnTo = `/dispatch/${dispatch.id}/edit`;
  const settled = dispatch.amount !== null && dispatch.outstandingAmount <= 0.005;

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Payments</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Record part-payments, track the amount still to receive and see every payment date.
          </p>
        </div>
        <StatusBadge status={dispatch.status} labels={DISPATCH_STATUS_LABELS} />
      </div>

      {dispatch.amount === null ? (
        <div className="px-5 py-8 text-center">
          <p className="text-sm font-medium text-slate-900">No bill amount recorded yet.</p>
          <p className="mt-1 text-sm text-slate-500">
            Enter the amount before GST in the form above to start tracking payments.
          </p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 px-5 py-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Total bill
              </p>
              <p className="mt-1 text-lg font-semibold text-slate-900">
                {formatINR(dispatch.amount)}
              </p>
              <p className="text-xs text-slate-400">
                Base {formatINR(dispatch.baseAmount ?? 0)} + GST {dispatch.gstPct}%
              </p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Received
              </p>
              <p className="mt-1 text-lg font-semibold text-emerald-700">
                {formatINR(dispatch.paidAmount)}
              </p>
              <p className="text-xs text-slate-400">
                {payments.length} payment{payments.length === 1 ? "" : "s"}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Still to receive
              </p>
              <p
                className={`mt-1 text-lg font-semibold ${
                  dispatch.outstandingAmount > 0.005 ? "text-rose-700" : "text-slate-900"
                }`}
              >
                {formatINR(dispatch.outstandingAmount)}
              </p>
              <p className="text-xs text-slate-400">
                {settled ? "Fully received" : "Still to receive"}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Due date
              </p>
              <p className="mt-1 text-lg font-semibold text-slate-900">
                {dispatch.dueDate ? formatDate(dispatch.dueDate) : "—"}
              </p>
              <p className="text-xs text-slate-400">
                {dispatch.status === "overdue" ? "Past the due date" : "Payment due"}
              </p>
            </div>
          </div>

          {!settled && (
            <form
              action={addDispatchPaymentAction}
              className="border-t border-slate-200 bg-slate-50/60 px-5 py-4"
            >
              <input type="hidden" name="dispatchId" value={dispatch.id} />
              <input type="hidden" name="returnTo" value={returnTo} />
              <p className="text-sm font-medium text-slate-900">Record a payment</p>
              <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-6">
                <div>
                  <label htmlFor="paymentDate" className="label">
                    Date
                  </label>
                  <input
                    id="paymentDate"
                    name="paymentDate"
                    type="date"
                    required
                    defaultValue={todayISO()}
                    className="field mt-1.5"
                  />
                </div>
                <div>
                  <label htmlFor="paymentAmount" className="label">
                    Amount (₹)
                  </label>
                  <input
                    id="paymentAmount"
                    name="amount"
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    max={dispatch.outstandingAmount}
                    defaultValue={dispatch.outstandingAmount.toFixed(2)}
                    className="field mt-1.5"
                  />
                </div>
                <div>
                  <label htmlFor="paymentMethod" className="label">
                    Method
                  </label>
                  <select
                    id="paymentMethod"
                    name="method"
                    required
                    defaultValue="upi"
                    className="field mt-1.5"
                  >
                    {PAYMENT_METHODS.map((method) => (
                      <option key={method.value} value={method.value}>
                        {method.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="lg:col-span-2">
                  <label htmlFor="paymentReference" className="label">
                    Reference <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="paymentReference"
                    name="reference"
                    type="text"
                    maxLength={100}
                    placeholder="Cheque no. / UTR"
                    className="field mt-1.5"
                  />
                </div>
                <div className="flex items-end">
                  <button type="submit" className="btn-primary w-full">
                    Add payment
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="border-t border-slate-200">
            <div className="flex items-center justify-between px-5 py-3">
              <h3 className="text-sm font-semibold text-slate-900">Payment history</h3>
              <p className="text-xs text-slate-500">Newest first</p>
            </div>

            {payments.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-slate-500">No payments recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-50/70 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <th className="px-5 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Method</th>
                      <th className="px-4 py-2.5">Reference</th>
                      <th className="px-4 py-2.5 text-right">Amount</th>
                      <th className="hidden px-4 py-2.5 lg:table-cell">Added by</th>
                      <th className="px-5 py-2.5 text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((payment) => (
                      <tr key={payment.id}>
                        <td className="whitespace-nowrap px-5 py-3 text-slate-600">
                          {formatDate(payment.paymentDate)}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                            {paymentMethodLabel(payment.method)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{payment.reference ?? "—"}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-slate-900">
                          {formatINR(payment.amount)}
                        </td>
                        <td className="hidden whitespace-nowrap px-4 py-3 text-slate-500 lg:table-cell">
                          {payment.createdByName ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-right">
                          <form action={deleteDispatchPaymentAction}>
                            <input type="hidden" name="id" value={payment.id} />
                            <ConfirmSubmitButton
                              message={`Remove the ${formatINR(payment.amount)} payment dated ${formatDate(payment.paymentDate)}?`}
                              className="rounded-md px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                            >
                              Remove
                            </ConfirmSubmitButton>
                          </form>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
