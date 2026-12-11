import assert from "node:assert/strict";
import test from "node:test";
import { calculateDispatchAmounts } from "../lib/dispatch-calc";
import { calculateGst } from "../lib/receipts";

test("derives the total amount from a per-piece rate", () => {
  assert.deepEqual(calculateDispatchAmounts({ quantity: 250, ratePerPiece: 12 }), {
    ratePerPiece: 12,
    amount: 3000,
  });
  assert.deepEqual(calculateDispatchAmounts({ quantity: 3, ratePerPiece: 4.255 }), {
    ratePerPiece: 4.26,
    amount: 12.78,
  });
});

test("derives the per-piece rate from a total amount", () => {
  assert.deepEqual(calculateDispatchAmounts({ quantity: 4, amount: 100 }), {
    ratePerPiece: 25,
    amount: 100,
  });
  assert.deepEqual(calculateDispatchAmounts({ quantity: 3, amount: 10 }), {
    ratePerPiece: 3.33,
    amount: 10,
  });
});

test("keeps both values when both are entered", () => {
  assert.deepEqual(
    calculateDispatchAmounts({ quantity: 10, ratePerPiece: 5, amount: 45 }),
    { ratePerPiece: 5, amount: 45 },
  );
});

test("leaves blank money fields empty", () => {
  assert.deepEqual(calculateDispatchAmounts({ quantity: 10 }), {
    ratePerPiece: null,
    amount: null,
  });
  assert.deepEqual(calculateDispatchAmounts({ quantity: 10, ratePerPiece: null, amount: null }), {
    ratePerPiece: null,
    amount: null,
  });
});

test("ignores invalid money values", () => {
  assert.deepEqual(calculateDispatchAmounts({ quantity: 10, ratePerPiece: -1 }), {
    ratePerPiece: null,
    amount: null,
  });
  assert.deepEqual(calculateDispatchAmounts({ quantity: 0, ratePerPiece: 5 }), {
    ratePerPiece: 5,
    amount: null,
  });
});

test("dispatch bill adds a changeable GST rate to the pre-GST amount", () => {
  const money = calculateDispatchAmounts({ quantity: 100, ratePerPiece: 10 });
  assert.deepEqual(calculateGst(money.amount, 18), {
    baseAmount: 1000,
    gstAmount: 180,
    totalAmount: 1180,
  });
  assert.deepEqual(calculateGst(money.amount, 12), {
    baseAmount: 1000,
    gstAmount: 120,
    totalAmount: 1120,
  });
  assert.deepEqual(calculateGst(null, 18), {
    baseAmount: null,
    gstAmount: 0,
    totalAmount: null,
  });
});
