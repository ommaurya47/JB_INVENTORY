/**
 * Receipt money rules: GST, payment status, outstanding balance and reminders.
 * Kept pure so the UI, server actions and tests all use the same numbers.
 */

export type PaymentMethod = "cash" | "upi" | "neft" | "rtgs" | "cheque";

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "upi", label: "UPI" },
  { value: "neft", label: "NEFT" },
  { value: "rtgs", label: "RTGS" },
  { value: "cheque", label: "Cheque" },
];

export function paymentMethodLabel(value: string): string {
  return PAYMENT_METHODS.find((method) => method.value === value)?.label ?? value;
}

export type ReceiptStatus = "paid" | "partial" | "unpaid" | "overdue" | "not_set";

export const RECEIPT_STATUS_LABELS: Record<ReceiptStatus, string> = {
  paid: "Paid",
  partial: "Partially paid",
  unpaid: "Unpaid",
  overdue: "Overdue",
  not_set: "No amount",
};

export const RECEIPT_DUE_DAYS = 45;
export const DEFAULT_REMINDER_START_DAYS = 7;
export const DEFAULT_REMINDER_INTERVAL_DAYS = 7;
export const MAX_REMINDER_DAYS = 45;

const round2 = (value: number) => Math.round(value * 100) / 100;

export function calculateGst(
  baseAmount: number | null,
  gstPct: number,
): { baseAmount: number | null; gstAmount: number; totalAmount: number | null } {
  if (baseAmount === null || !Number.isFinite(baseAmount) || baseAmount < 0) {
    return { baseAmount: null, gstAmount: 0, totalAmount: null };
  }

  const pct = Number.isFinite(gstPct) ? Math.min(Math.max(gstPct, 0), 100) : 0;
  const base = round2(baseAmount);
  const gstAmount = round2((base * pct) / 100);

  return { baseAmount: base, gstAmount, totalAmount: round2(base + gstAmount) };
}

export function totalPaid(payments: { amount: number }[]): number {
  return round2(payments.reduce((sum, payment) => sum + payment.amount, 0));
}

export function receiptBalance(totalAmount: number | null, paidAmount: number): number {
  if (totalAmount === null) return 0;
  return Math.max(round2(totalAmount - paidAmount), 0);
}

export function receiptStatus({
  totalAmount,
  paidAmount,
  dueDate,
  today,
}: {
  totalAmount: number | null;
  paidAmount: number;
  dueDate: string | null;
  today: string;
}): ReceiptStatus {
  if (totalAmount === null) return "not_set";

  const outstanding = receiptBalance(totalAmount, paidAmount);
  if (outstanding <= 0.005) return "paid";
  if (dueDate && today > dueDate) return "overdue";
  if (paidAmount > 0.005) return "partial";
  return "unpaid";
}

export function addDays(dateISO: string, days: number): string {
  const [year, month, day] = dateISO.split("-").map(Number);
  const date = new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * The next date this bill should appear in the reminder list.
 * The first reminder is `startDays` after the bill date; after that it repeats
 * every `intervalDays` from the last marked reminder.
 */
export function nextReminderDate({
  receiptDate,
  startDays,
  intervalDays,
  lastRemindedOn,
  paid,
}: {
  receiptDate: string;
  startDays: number;
  intervalDays: number;
  lastRemindedOn: string | null;
  paid: boolean;
}): string | null {
  if (paid) return null;

  const start = Number.isFinite(startDays) ? Math.max(Math.floor(startDays), 0) : 0;
  const interval = Number.isFinite(intervalDays) ? Math.max(Math.floor(intervalDays), 1) : 1;

  if (lastRemindedOn) return addDays(lastRemindedOn, interval);
  return addDays(receiptDate, start);
}

export function isReminderDue(nextReminder: string | null, today: string): boolean {
  return nextReminder !== null && nextReminder <= today;
}

/**
 * Builds a wa.me link for a supplier phone number. Indian numbers without a
 * country code get 91 prefixed; anything already prefixed is left alone.
 */
export function whatsappLink(phone: string | null, message: string): string | null {
  if (!phone) return null;

  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10) return null;

  const withCountry = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${withCountry}?text=${encodeURIComponent(message)}`;
}
