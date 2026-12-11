import assert from "node:assert/strict";
import test from "node:test";
import { formatGstNo, isValidGstNo, normaliseGstNo } from "../lib/gst";

test("GST numbers are trimmed, unspaced and uppercased", () => {
  assert.equal(normaliseGstNo(" 27aapfu0939f1zv "), "27AAPFU0939F1ZV");
  assert.equal(normaliseGstNo("27 AAPFU 0939 F1ZV"), "27AAPFU0939F1ZV");
});

test("blank GST numbers become null", () => {
  assert.equal(normaliseGstNo(""), null);
  assert.equal(normaliseGstNo("   "), null);
  assert.equal(normaliseGstNo(null), null);
  assert.equal(normaliseGstNo(undefined), null);
});

test("a real 15-character GSTIN is valid", () => {
  assert.equal(isValidGstNo("27AAPFU0939F1ZV"), true);
  assert.equal(isValidGstNo("27aapfu0939f1zv"), true);
  assert.equal(isValidGstNo(" 27 AAPFU 0939 F1ZV "), true);
});

test("malformed GST numbers are rejected", () => {
  assert.equal(isValidGstNo("27AAPFU0939F1Z"), false);
  assert.equal(isValidGstNo("27AAPFU0939F1ZVX"), false);
  assert.equal(isValidGstNo("27AAPF00939F1ZV"), false);
  assert.equal(isValidGstNo("27AAPFUO939F1ZV"), false);
  assert.equal(isValidGstNo("27AAPFU0939F1XV"), false);
  assert.equal(isValidGstNo(""), false);
  assert.equal(isValidGstNo(null), false);
});

test("display formatting matches the stored GSTIN", () => {
  assert.equal(formatGstNo(" 27 aapfu 0939 f1zv "), "27AAPFU0939F1ZV");
  assert.equal(formatGstNo(null), null);
});
