import assert from "node:assert/strict";
import test from "node:test";
import {
  clampWastagePct,
  DEFAULT_WASTAGE_PCT,
  MAX_WASTAGE_PCT,
  settingsSchema,
} from "../lib/settings";

test("valid settings pass validation", () => {
  const parsed = settingsSchema.safeParse({
    companyName: "  JB Inventory  ",
    defaultWastagePct: "3.5",
  });

  assert.equal(parsed.success, true);
  if (!parsed.success) return;

  assert.equal(parsed.data.companyName, "JB Inventory");
  assert.equal(parsed.data.defaultWastagePct, 3.5);
});

test("settings reject an empty name and out-of-range wastage", () => {
  assert.equal(
    settingsSchema.safeParse({ companyName: "  ", defaultWastagePct: "3" }).success,
    false,
  );
  assert.equal(
    settingsSchema.safeParse({ companyName: "JB", defaultWastagePct: "-1" }).success,
    false,
  );
  assert.equal(
    settingsSchema.safeParse({ companyName: "JB", defaultWastagePct: "100" }).success,
    false,
  );
});

test("stored wastage values are clamped safely", () => {
  assert.equal(clampWastagePct(3), 3);
  assert.equal(clampWastagePct(MAX_WASTAGE_PCT + 10), MAX_WASTAGE_PCT);
  assert.equal(clampWastagePct(Number.NaN), DEFAULT_WASTAGE_PCT);
  assert.equal(clampWastagePct(-5), DEFAULT_WASTAGE_PCT);
});

test("report branding is optional and trimmed", () => {
  const parsed = settingsSchema.safeParse({
    companyName: "JB Inventory",
    companyAddress: "  12 Market Road, Pune  ",
    companyLogoUrl: "  https://example.com/logo.png  ",
    defaultWastagePct: "3",
  });

  assert.equal(parsed.success, true);
  if (!parsed.success) return;

  assert.equal(parsed.data.companyAddress, "12 Market Road, Pune");
  assert.equal(parsed.data.companyLogoUrl, "https://example.com/logo.png");

  const empty = settingsSchema.safeParse({
    companyName: "JB Inventory",
    defaultWastagePct: "3",
  });

  assert.equal(empty.success, true);
  if (!empty.success) return;

  assert.equal(empty.data.companyAddress, "");
  assert.equal(empty.data.companyLogoUrl, "");
});

test("report branding rejects non-http logo URLs", () => {
  assert.equal(
    settingsSchema.safeParse({
      companyName: "JB",
      companyLogoUrl: "javascript:alert(1)",
      defaultWastagePct: "3",
    }).success,
    false,
  );
  assert.equal(
    settingsSchema.safeParse({
      companyName: "JB",
      companyLogoUrl: "/local/logo.png",
      defaultWastagePct: "3",
    }).success,
    false,
  );
});
