import { RECEIPT_STATUS_LABELS, type ReceiptStatus } from "@/lib/receipts";

const styles: Record<ReceiptStatus, string> = {
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  partial: "bg-amber-50 text-amber-700 ring-amber-200",
  unpaid: "bg-slate-100 text-slate-600 ring-slate-200",
  overdue: "bg-rose-50 text-rose-700 ring-rose-200",
  not_set: "bg-slate-50 text-slate-400 ring-slate-200",
};

/** Dispatch money comes in from customers, so "paid" reads as "received". */
export const DISPATCH_STATUS_LABELS: Record<ReceiptStatus, string> = {
  paid: "Received",
  partial: "Partially received",
  unpaid: "Not received",
  overdue: "Overdue",
  not_set: "No amount",
};

export function StatusBadge({
  status,
  labels,
}: {
  status: ReceiptStatus;
  labels?: Partial<Record<ReceiptStatus, string>>;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${styles[status]}`}
    >
      {labels?.[status] ?? RECEIPT_STATUS_LABELS[status]}
    </span>
  );
}
