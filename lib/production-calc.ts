import { calculateShotPlan } from "./calculators";

/**
 * The single source of truth for the production formula.
 *
 * Two modes are supported:
 *
 * Shot mode (matches the Material plan calculator)
 *   shots          = floor(material weight in g ÷ sheet/shot weight in g)
 *   finishedPieces = shots × cavities, less extra rejects
 *   wastage        = runner scrap + rejected pieces
 *   leftover       = material after the last complete shot
 *
 * Piece-weight mode (legacy runs, and runs with no shot weight/cavities)
 *   gross pieces = material weight (kg) × 1000 ÷ piece weight (g)
 *   good pieces  = floor(gross pieces × (1 − wastage %))
 */
export type ProductionFormulaInput = {
  /** Material actually consumed, in kilograms. */
  materialKg: number;
  /** Weight of one finished piece, in grams. */
  pieceWeightG: number;
  /** Wastage percentage, e.g. 3 for 3%. In shot mode this is extra rejects. */
  wastagePct: number;
};

export function calculateProductionPieces({
  materialKg,
  pieceWeightG,
  wastagePct,
}: ProductionFormulaInput): number {
  if (!Number.isFinite(materialKg) || !Number.isFinite(pieceWeightG)) return 0;
  if (materialKg <= 0 || pieceWeightG <= 0) return 0;

  const wastage = Number.isFinite(wastagePct)
    ? Math.min(Math.max(wastagePct, 0), 99.999)
    : 0;

  const grossPieces = (materialKg * 1000) / pieceWeightG;
  const goodPieces = grossPieces * (1 - wastage / 100);

  return Math.max(0, Math.floor(goodPieces));
}

// ---------------------------------------------------------------------------
// Combined production outcome (shot mode with a piece-weight fallback)
// ---------------------------------------------------------------------------

export type ProductionOutcomeInput = ProductionFormulaInput & {
  /** Full sheet/shot weight in grams. Omit to use piece-weight mode. */
  shotWeightG?: number | null;
  /** Mould cavities per shot. Omit to use piece-weight mode. */
  cavities?: number | null;
};

export type ProductionOutcome = {
  /** Which formula produced the result. */
  mode: "shot" | "piece";
  /** False when the inputs cannot produce a usable result. */
  valid: boolean;
  /** True when only one of shot weight and cavities was supplied. */
  incompleteShotInputs: boolean;
  /** True when cavities × piece weight is heavier than the sheet. */
  finishedExceedsShot: boolean;
  /** Complete shots (shot mode only). */
  shots: number;
  /** Piece count used for stock when actual pieces are left blank. */
  calculatedPieces: number;
  /** Runner scrap plus rejected pieces, in kilograms. */
  calculatedWastageKg: number;
  /** Raw material after the last complete shot, in kilograms. */
  leftoverMaterialKg: number;
  /** Runner scrap from one shot, in grams (shot mode only). */
  runnerScrapPerShotG: number;
};

const EMPTY_OUTCOME: ProductionOutcome = {
  mode: "piece",
  valid: false,
  incompleteShotInputs: false,
  finishedExceedsShot: false,
  shots: 0,
  calculatedPieces: 0,
  calculatedWastageKg: 0,
  leftoverMaterialKg: 0,
  runnerScrapPerShotG: 0,
};

function isPositive(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/**
 * Chooses shot mode when both shot weight and cavities are supplied, otherwise
 * falls back to the original piece-weight formula. This keeps historic and
 * simple runs working while letting production match the Material plan.
 */
export function calculateProductionOutcome({
  materialKg,
  pieceWeightG,
  wastagePct,
  shotWeightG,
  cavities,
}: ProductionOutcomeInput): ProductionOutcome {
  const hasShotWeight = isPositive(shotWeightG);
  const hasCavities = isPositive(cavities);

  if (hasShotWeight !== hasCavities) {
    return { ...EMPTY_OUTCOME, incompleteShotInputs: true };
  }

  if (hasShotWeight && hasCavities) {
    const plan = calculateShotPlan({
      materialG: materialKg * 1000,
      shotWeightG,
      cavities,
      finishedWeightG: pieceWeightG,
      rejectPct: wastagePct,
    });

    return {
      mode: "shot",
      valid: plan.valid,
      incompleteShotInputs: false,
      finishedExceedsShot: plan.finishedExceedsShot,
      shots: plan.shots,
      calculatedPieces: plan.finishedPieces,
      calculatedWastageKg: plan.totalWastageG / 1000,
      leftoverMaterialKg: plan.leftoverMaterialG / 1000,
      runnerScrapPerShotG: plan.runnerScrapPerShotG,
    };
  }

  const wastage = Number.isFinite(wastagePct)
    ? Math.min(Math.max(wastagePct, 0), 99.999) / 100
    : 0;

  return {
    mode: "piece",
    valid: isPositive(materialKg) && isPositive(pieceWeightG),
    incompleteShotInputs: false,
    finishedExceedsShot: false,
    shots: 0,
    calculatedPieces: calculateProductionPieces({
      materialKg,
      pieceWeightG,
      wastagePct,
    }),
    calculatedWastageKg: isPositive(materialKg) ? materialKg * wastage : 0,
    leftoverMaterialKg: 0,
    runnerScrapPerShotG: 0,
  };
}
