import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateProductionOutcome,
  calculateProductionPieces,
} from "../lib/production-calc";

test("calculates pieces from material weight and piece weight", () => {
  assert.equal(
    calculateProductionPieces({ materialKg: 2, pieceWeightG: 10, wastagePct: 0 }),
    200,
  );
  assert.equal(
    calculateProductionPieces({ materialKg: 1.5, pieceWeightG: 12.5, wastagePct: 0 }),
    120,
  );
});

test("applies wastage to the calculated pieces", () => {
  assert.equal(
    calculateProductionPieces({ materialKg: 2, pieceWeightG: 10, wastagePct: 3 }),
    194,
  );
  assert.equal(
    calculateProductionPieces({ materialKg: 2, pieceWeightG: 10, wastagePct: 10 }),
    180,
  );
});

test("rounds down to whole finished pieces", () => {
  assert.equal(
    calculateProductionPieces({ materialKg: 1.5, pieceWeightG: 12.5, wastagePct: 3 }),
    116,
  );
});

test("invalid or unusable inputs produce zero", () => {
  assert.equal(
    calculateProductionPieces({ materialKg: 0, pieceWeightG: 10, wastagePct: 3 }),
    0,
  );
  assert.equal(
    calculateProductionPieces({ materialKg: 2, pieceWeightG: 0, wastagePct: 3 }),
    0,
  );
  assert.equal(
    calculateProductionPieces({ materialKg: Number.NaN, pieceWeightG: 10, wastagePct: 3 }),
    0,
  );
});

test("shot mode matches the Material plan 1 ton example", () => {
  const outcome = calculateProductionOutcome({
    materialKg: 1000,
    pieceWeightG: 12.5,
    wastagePct: 0,
    shotWeightG: 72,
    cavities: 4,
  });

  assert.equal(outcome.mode, "shot");
  assert.equal(outcome.valid, true);
  assert.equal(outcome.shots, 13888);
  assert.equal(outcome.calculatedPieces, 55552);
  assert.equal(outcome.runnerScrapPerShotG, 22);
  assert.equal(outcome.calculatedWastageKg, 305.536);
  assert.equal(outcome.leftoverMaterialKg, 0.064);
});

test("shot mode adds rejected pieces to total wastage", () => {
  const outcome = calculateProductionOutcome({
    materialKg: 1000,
    pieceWeightG: 12.5,
    wastagePct: 3,
    shotWeightG: 72,
    cavities: 4,
  });

  assert.equal(outcome.calculatedPieces, 53886);
  assert.equal(outcome.calculatedWastageKg, 326.361);
  assert.equal(outcome.leftoverMaterialKg, 0.064);
});

test("no shot inputs fall back to the piece-weight formula", () => {
  const outcome = calculateProductionOutcome({
    materialKg: 2,
    pieceWeightG: 10,
    wastagePct: 3,
    shotWeightG: null,
    cavities: null,
  });

  assert.equal(outcome.mode, "piece");
  assert.equal(outcome.valid, true);
  assert.equal(outcome.calculatedPieces, 194);
  assert.equal(outcome.calculatedWastageKg, 0.06);
  assert.equal(outcome.leftoverMaterialKg, 0);
});

test("only one shot input is rejected", () => {
  const onlyWeight = calculateProductionOutcome({
    materialKg: 1000,
    pieceWeightG: 12.5,
    wastagePct: 0,
    shotWeightG: 72,
  });
  const onlyCavities = calculateProductionOutcome({
    materialKg: 1000,
    pieceWeightG: 12.5,
    wastagePct: 0,
    cavities: 4,
  });

  for (const outcome of [onlyWeight, onlyCavities]) {
    assert.equal(outcome.valid, false);
    assert.equal(outcome.incompleteShotInputs, true);
    assert.equal(outcome.calculatedPieces, 0);
  }
});

test("finished pieces heavier than the shot are rejected", () => {
  const outcome = calculateProductionOutcome({
    materialKg: 1000,
    pieceWeightG: 10,
    wastagePct: 0,
    shotWeightG: 72,
    cavities: 10,
  });

  assert.equal(outcome.valid, false);
  assert.equal(outcome.finishedExceedsShot, true);
  assert.equal(outcome.calculatedPieces, 0);
});
