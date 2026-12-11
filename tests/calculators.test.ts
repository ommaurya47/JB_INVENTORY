import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateCost,
  calculateMachineOutput,
  calculateMaterialNeeded,
  calculateProductionTime,
  calculateShotPlan,
  calculateShotPlanForTarget,
} from "../lib/calculators";
import { calculateProductionPieces } from "../lib/production-calc";

test("machine output multiplies shots by cavities", () => {
  const result = calculateMachineOutput({ cavities: 8, shortsPerMin: 12, hours: 10 });

  assert.equal(result.totalShorts, 7200);
  assert.equal(result.totalPieces, 57600);
  assert.equal(result.shortsPerHour, 720);
  assert.equal(result.piecesPerHour, 5760);
});

test("machine output accepts fractional running hours", () => {
  const result = calculateMachineOutput({ cavities: 4, shortsPerMin: 10, hours: 7.5 });

  assert.equal(result.totalShorts, 4500);
  assert.equal(result.totalPieces, 18000);
});

test("machine output rejects unusable inputs", () => {
  assert.equal(calculateMachineOutput({ cavities: 0, shortsPerMin: 12, hours: 10 }).totalPieces, 0);
  assert.equal(calculateMachineOutput({ cavities: 8, shortsPerMin: 0, hours: 10 }).totalPieces, 0);
  assert.equal(calculateMachineOutput({ cavities: 8, shortsPerMin: 12, hours: 0 }).totalPieces, 0);
  assert.equal(calculateMachineOutput({ cavities: 8, shortsPerMin: 12, hours: -1 }).totalPieces, 0);
});

test("material needed includes wastage", () => {
  // 1,000 pieces × 10 g = 10 kg of good output. With 0% wastage that is 10 kg.
  assert.equal(calculateMaterialNeeded({ pieces: 1000, pieceWeightG: 10, wastagePct: 0 }), 10);

  // With 3% wastage the same output needs slightly more raw material.
  const withWastage = calculateMaterialNeeded({ pieces: 1000, pieceWeightG: 10, wastagePct: 3 });
  assert.ok(Math.abs(withWastage - 10 / 0.97) < 1e-9);
});

test("material needed and production pieces are inverses", () => {
  const materialKg = calculateMaterialNeeded({ pieces: 10000, pieceWeightG: 12, wastagePct: 3 });
  const pieces = calculateProductionPieces({ materialKg, pieceWeightG: 12, wastagePct: 3 });

  assert.equal(pieces, 10000);
});

test("material needed rejects unusable inputs", () => {
  assert.equal(calculateMaterialNeeded({ pieces: 0, pieceWeightG: 10, wastagePct: 3 }), 0);
  assert.equal(calculateMaterialNeeded({ pieces: 100, pieceWeightG: 0, wastagePct: 3 }), 0);
  assert.equal(calculateMaterialNeeded({ pieces: 100, pieceWeightG: 10, wastagePct: 100 }), 0);
});

test("production time estimates rate, days and remaining hours", () => {
  const result = calculateProductionTime({
    producedPieces: 5000,
    producedHours: 10,
    targetPieces: 20000,
    workHoursPerDay: 8,
  });

  assert.equal(result.ratePerHour, 500);
  assert.equal(result.totalHoursNeeded, 40);
  assert.equal(result.totalDaysNeeded, 5);
  assert.equal(result.daysNeeded, 5);
  assert.equal(result.remainingHours, 0);
});

test("production time keeps whole days and leftover hours", () => {
  const result = calculateProductionTime({
    producedPieces: 4000,
    producedHours: 8,
    targetPieces: 13000,
    workHoursPerDay: 8,
  });

  // 13,000 ÷ 500 = 26 hours = 3 days 2 hours.
  assert.equal(result.ratePerHour, 500);
  assert.equal(result.totalHoursNeeded, 26);
  assert.equal(result.daysNeeded, 3);
  assert.ok(Math.abs(result.remainingHours - 2) < 1e-9);
});

test("production time rejects unusable inputs", () => {
  const result = calculateProductionTime({
    producedPieces: 0,
    producedHours: 8,
    targetPieces: 1000,
    workHoursPerDay: 8,
  });
  assert.equal(result.ratePerHour, 0);
  assert.equal(result.daysNeeded, 0);
});

test("cost calculator follows the desktop formula", () => {
  const result = calculateCost({
    materialPrice: 100,
    trayWeight: 10,
    sheetWeight: 100,
    scrapPrice: 20,
    conversionPercent: 10,
    cavities: 8,
    piecesPerCarton: 500,
    cartonPrice: 250,
  });

  assert.equal(result.valid, true);
  assert.equal(result.rawMaterial, 10);
  assert.equal(result.conversion, 1);
  assert.equal(result.costWithRawAndConversion, 11);
  assert.equal(result.totalTrayWeight, 80);
  assert.equal(result.scrapWeight, 20);
  assert.equal(result.scrapValue, 0.4);
  assert.equal(result.costPerPiece, 1.325);
  assert.equal(result.cartonPerPiece, 0.5);
  assert.equal(result.finalCost, 1.825);
});

test("cost calculator never produces negative scrap", () => {
  const result = calculateCost({
    materialPrice: 100,
    trayWeight: 20,
    sheetWeight: 100,
    scrapPrice: 20,
    conversionPercent: 0,
    cavities: 8,
    piecesPerCarton: 100,
    cartonPrice: 100,
  });

  assert.equal(result.scrapWeight, 0);
  assert.equal(result.scrapValue, 0);
});

test("cost calculator rejects unusable inputs", () => {
  const result = calculateCost({
    materialPrice: 0,
    trayWeight: 10,
    sheetWeight: 100,
    scrapPrice: 20,
    conversionPercent: 10,
    cavities: 8,
    piecesPerCarton: 500,
    cartonPrice: 250,
  });

  assert.equal(result.valid, false);
  assert.equal(result.finalCost, 0);
});

test("shot plan matches the 1 ton manufacturing example", () => {
  const result = calculateShotPlan({
    materialG: 1_000_000,
    shotWeightG: 72,
    cavities: 4,
    finishedWeightG: 12.5,
    rejectPct: 0,
  });

  assert.equal(result.valid, true);
  assert.equal(result.shots, 13888);
  assert.equal(result.grossPieces, 55552);
  assert.equal(result.finishedPieces, 55552);
  assert.equal(result.rejectedPieces, 0);
  assert.equal(result.finishedWeightPerShotG, 50);
  assert.equal(result.runnerScrapPerShotG, 22);
  assert.equal(result.runnerScrapG, 305536);
  assert.equal(result.totalWastageG, 305536);
  assert.equal(result.finishedProductG, 694400);
  assert.equal(result.leftoverMaterialG, 64);
  assert.ok(Math.abs(result.yieldPct - 69.44) < 1e-9);
});

test("shot plan counts whole shots only", () => {
  const result = calculateShotPlan({
    materialG: 1_000_000,
    shotWeightG: 72,
    cavities: 4,
    finishedWeightG: 12.5,
    rejectPct: 0,
  });

  // 1,000,000 g ÷ 72 g is 13,888.88, so the last shot is not counted.
  assert.equal(result.materialUsedG, 999936);
  assert.equal(result.shots * 72 + result.leftoverMaterialG, 1_000_000);
});

test("shot plan adds rejected pieces to total wastage", () => {
  const result = calculateShotPlan({
    materialG: 1_000_000,
    shotWeightG: 72,
    cavities: 4,
    finishedWeightG: 12.5,
    rejectPct: 2,
  });

  assert.equal(result.rejectedPieces, 1111);
  assert.equal(result.finishedPieces, 54441);
  assert.equal(result.rejectedWeightG, 13887.5);
  assert.equal(result.runnerScrapG, 305536);
  assert.equal(result.totalWastageG, 319423.5);
  assert.equal(result.leftoverMaterialG, 64);
});

test("shot plan finds the material needed for a target", () => {
  const result = calculateShotPlanForTarget({
    targetPieces: 55552,
    shotWeightG: 72,
    cavities: 4,
    finishedWeightG: 12.5,
    rejectPct: 0,
  });

  assert.equal(result.valid, true);
  assert.equal(result.shots, 13888);
  assert.equal(result.finishedPieces, 55552);
  assert.equal(result.materialUsedG, 999936);
  assert.equal(result.leftoverMaterialG, 0);
  assert.equal(result.runnerScrapG, 305536);
});

test("shot plan target rounds up for rejections", () => {
  const result = calculateShotPlanForTarget({
    targetPieces: 55552,
    shotWeightG: 72,
    cavities: 4,
    finishedWeightG: 12.5,
    rejectPct: 2,
  });

  assert.equal(result.shots, 14172);
  assert.equal(result.grossPieces, 56688);
  assert.equal(result.rejectedPieces, 1133);
  assert.equal(result.finishedPieces, 55555);
  assert.ok(result.finishedPieces >= 55552);
});

test("shot plan rejects pieces heavier than the sheet", () => {
  const result = calculateShotPlan({
    materialG: 1_000_000,
    shotWeightG: 72,
    cavities: 4,
    finishedWeightG: 20,
    rejectPct: 0,
  });

  assert.equal(result.valid, false);
  assert.equal(result.finishedExceedsShot, true);
  assert.equal(result.finishedPieces, 0);
});

test("shot plan keeps exact divisions whole", () => {
  const result = calculateShotPlan({
    materialG: 720,
    shotWeightG: 72,
    cavities: 4,
    finishedWeightG: 12.5,
    rejectPct: 0,
  });

  assert.equal(result.shots, 10);
  assert.equal(result.finishedPieces, 40);
  assert.equal(result.leftoverMaterialG, 0);
});

test("shot plan rejects unusable inputs", () => {
  const base = {
    materialG: 1_000_000,
    shotWeightG: 72,
    cavities: 4,
    finishedWeightG: 12.5,
    rejectPct: 0,
  };
  const targetBase = {
    targetPieces: 55552,
    shotWeightG: 72,
    cavities: 4,
    finishedWeightG: 12.5,
    rejectPct: 0,
  };

  assert.equal(calculateShotPlan({ ...base, materialG: 0 }).valid, false);
  assert.equal(calculateShotPlan({ ...base, shotWeightG: 0 }).valid, false);
  assert.equal(calculateShotPlan({ ...base, cavities: 0 }).valid, false);
  assert.equal(calculateShotPlan({ ...base, finishedWeightG: 0 }).valid, false);
  assert.equal(calculateShotPlanForTarget({ ...targetBase, targetPieces: 0 }).valid, false);
});
