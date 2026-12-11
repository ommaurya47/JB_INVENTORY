import assert from "node:assert/strict";
import test from "node:test";
import {
  addDays,
  calculateGst,
  isReminderDue,
  nextReminderDate,
  receiptBalance,
  receiptStatus,
  totalPaid,
  whatsappLink,
} from "../lib/receipts";

test("GST is added on top of the base amount", () => {
  const result = calculateGst(1000, 18);

  assert.equal(result.baseAmount, 1000);
  assert.equal(result.gstAmount, 180);
  assert.equal(result.totalAmount, 1180);
});

test("GST rounds paise correctly", () => {
  const result = calculateGst(1234.56, 18);

  assert.equal(result.baseAmount, 1234.56);
  assert.equal(result.gstAmount, 222.22);
  assert.equal(result.totalAmount, 1456.78);
});

test("GST handles a missing amount and clamps the percentage", () => {
  assert.deepEqual(calculateGst(null, 18), {
    baseAmount: null,
    gstAmount: 0,
    totalAmount: null,
  });

  assert.equal(calculateGst(100, 150).totalAmount, 200);
  assert.equal(calculateGst(100, -5).totalAmount, 100);
});

test("payments add up and are rounded to paise", () => {
  assert.equal(totalPaid([{ amount: 100 }, { amount: 50.555 }]), 150.56);
  assert.equal(totalPaid([]), 0);
});

test("outstanding balance never goes below zero", () => {
  assert.equal(receiptBalance(1000, 400), 600);
  assert.equal(receiptBalance(1000, 1000), 0);
  assert.equal(receiptBalance(1000, 1200), 0);
  assert.equal(receiptBalance(null, 400), 0);
});

test("payment status follows paid, partial, unpaid and overdue rules", () => {
  const today = "2026-11-05";
  const dueDate = "2026-12-16";

  assert.equal(
    receiptStatus({ totalAmount: 1000, paidAmount: 0, dueDate, today }),
    "unpaid",
  );

  assert.equal(
    receiptStatus({ totalAmount: 1000, paidAmount: 500, dueDate, today }),
    "partial",
  );

  assert.equal(
    receiptStatus({ totalAmount: 1000, paidAmount: 1000, dueDate, today }),
    "paid",
  );

  assert.equal(
    receiptStatus({
      totalAmount: 1000,
      paidAmount: 0,
      dueDate: "2026-11-04",
      today,
    }),
    "overdue",
  );

  assert.equal(
    receiptStatus({ totalAmount: null, paidAmount: 0, dueDate, today }),
    "not_set",
  );
});

test("dates roll over months and years", () => {
  assert.equal(addDays("2026-11-01", 45), "2026-12-16");
  assert.equal(addDays("2026-12-20", 20), "2027-01-09");
  assert.equal(addDays("2026-11-05", 0), "2026-11-05");
});

test("the first reminder starts after the configured days", () => {
  assert.equal(
    nextReminderDate({
      receiptDate: "2026-11-01",
      startDays: 7,
      intervalDays: 7,
      lastRemindedOn: null,
      paid: false,
    }),
    "2026-11-08",
  );
});

test("a marked reminder moves to the next repeat date", () => {
  assert.equal(
    nextReminderDate({
      receiptDate: "2026-11-01",
      startDays: 7,
      intervalDays: 7,
      lastRemindedOn: "2026-11-10",
      paid: false,
    }),
    "2026-11-17",
  );

  assert.equal(
    nextReminderDate({
      receiptDate: "2026-11-01",
      startDays: 7,
      intervalDays: 1,
      lastRemindedOn: "2026-11-10",
      paid: false,
    }),
    "2026-11-11",
  );
});

test("a paid bill never needs another reminder", () => {
  assert.equal(
    nextReminderDate({
      receiptDate: "2026-11-01",
      startDays: 7,
      intervalDays: 7,
      lastRemindedOn: null,
      paid: true,
    }),
    null,
  );
});

test("a reminder is due on or after its next date", () => {
  assert.equal(isReminderDue("2026-11-08", "2026-11-08"), true);
  assert.equal(isReminderDue("2026-11-07", "2026-11-08"), true);
  assert.equal(isReminderDue("2026-11-09", "2026-11-08"), false);
  assert.equal(isReminderDue(null, "2026-11-08"), false);
});

test("WhatsApp links use Indian country codes and encode the message", () => {
  const link = whatsappLink("98765 43210", "Payment due ₹1,000");

  assert.ok(link?.startsWith("https://wa.me/919876543210?text="));
  assert.equal(link?.includes("Payment%20due%20%E2%82%B91%2C000"), true);

  assert.ok(whatsappLink("+91 98765 43210", "Hi")?.startsWith("https://wa.me/919876543210"));
  assert.equal(whatsappLink(null, "Hi"), null);
  assert.equal(whatsappLink("12345", "Hi"), null);
});
