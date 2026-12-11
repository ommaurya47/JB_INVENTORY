import assert from "node:assert/strict";
import test from "node:test";
import {
  brandMark,
  formatINR,
  formatKg,
  formatNumber,
  kgToGrams,
  piecesPerKg,
  tonsToKg,
} from "../lib/format";

test("tons convert to kilograms", () => {
  assert.equal(tonsToKg(1), 1000);
  assert.equal(tonsToKg(2.5), 2500);
});

test("kilograms convert to grams", () => {
  assert.equal(kgToGrams(1), 1000);
  assert.equal(kgToGrams(0.025), 25);
});

test("rupees use Indian digit grouping", () => {
  assert.equal(formatINR(125000), "₹1,25,000");
  assert.equal(formatINR("2500.5"), "₹2,500.5");
  assert.equal(formatINR(Number.NaN), "₹0");
});

test("piece weight converts to pieces per kilogram", () => {
  assert.equal(piecesPerKg(10), 100);
  assert.equal(piecesPerKg(2.5), 400);
  assert.equal(piecesPerKg(0), 0);
  assert.equal(piecesPerKg(Number.NaN), 0);
});

test("large weights display in tons", () => {
  assert.equal(formatKg(2500), "2.5 t");
  assert.equal(formatKg(250), "250 kg");
});

test("invalid numbers fall back safely", () => {
  assert.equal(formatNumber("abc"), "0");
});

test("brand mark uses the start of the company name", () => {
  assert.equal(brandMark("JB Inventory"), "JB");
  assert.equal(brandMark("JB Plast"), "JB");
  assert.equal(brandMark("Shree PET Traders"), "SH");
  assert.equal(brandMark("  "), "JB");
});
