/**
 * Calculation helpers ported from the JB Plast desktop app.
 *
 * The Flutter app keeps these formulas inside Riverpod notifiers mixed with
 * database history. Here they are pure functions with no UI or storage, so the
 * browser preview, server code and tests always agree.
 *
 * Ported formulas
 * ---------------
 * Machine output   totalShorts = shotsPerMin × 60 × hours
 *                  totalPieces = totalShorts × cavities
 *
 * Production time  ratePerHour      = producedPieces ÷ producedHours
 *                  totalHoursNeeded = targetPieces ÷ ratePerHour
 *                  totalDaysNeeded  = totalHoursNeeded ÷ workHoursPerDay
 *                  daysNeeded       = floor(totalDaysNeeded)
 *                  remainingHours   = fractional days × workHoursPerDay
 *
 * Cost per piece   rawMaterial     = sheetWeight × materialPrice ÷ 1000
 *                  conversion      = rawMaterial × conversionPercent ÷ 100
 *                  scrapWeight     = max(sheetWeight − trayWeight × cavities, 0)
 *                  scrapValue      = scrapWeight × scrapPrice ÷ 1000
 *                  costPerPiece    = (rawMaterial + conversion − scrapValue) ÷ cavities
 *                  cartonPerPiece  = cartonPrice ÷ piecesPerCarton
 *                  finalCost       = costPerPiece + cartonPerPiece
 *
 * Added for JB Inventory
 * ----------------------
 * material needed for a target piece count, including wastage. This is the
 * inverse of the production formula in `lib/production-calc.ts`.
 *
 * Shot plan      shots          = floor(materialG ÷ shotWeightG)
 *                grossPieces    = shots × cavities
 *                rejectedPieces = floor(grossPieces × rejectPct ÷ 100)
 *                finishedPieces = grossPieces − rejectedPieces
 *                runnerScrap    = shots × (shotWeightG − cavities × finishedWeightG)
 *                leftover       = materialG − shots × shotWeightG
 *                totalWastage   = runnerScrap + rejectedPieces × finishedWeightG
 */

function isPositive(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function isNonNegative(value: number): boolean {
  return Number.isFinite(value) && value >= 0;
}

/** Wastage is a percentage; keep it in the same 0–99.999 range as production. */
export function clampWastagePct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(value, 0), 99.999);
}

// ---------------------------------------------------------------------------
// Machine output (desktop app: Production Calculator)
// ---------------------------------------------------------------------------

export type MachineOutputInput = {
  /** Mould cavities. Whole number. */
  cavities: number;
  /** Moulding shots per minute. Whole number. */
  shortsPerMin: number;
  /** Running hours. Decimals allowed, e.g. 7.5. */
  hours: number;
};

export type MachineOutputResult = {
  /** Total shots (cycles) in the run. */
  totalShorts: number;
  /** Total pieces from all cavities. */
  totalPieces: number;
  /** Pieces per full running hour. */
  piecesPerHour: number;
  /** Shots per full running hour. */
  shortsPerHour: number;
};

const EMPTY_MACHINE_OUTPUT: MachineOutputResult = {
  totalShorts: 0,
  totalPieces: 0,
  piecesPerHour: 0,
  shortsPerHour: 0,
};

export function calculateMachineOutput({
  cavities,
  shortsPerMin,
  hours,
}: MachineOutputInput): MachineOutputResult {
  if (!isPositive(cavities) || !isPositive(shortsPerMin) || !isPositive(hours)) {
    return EMPTY_MACHINE_OUTPUT;
  }

  const moulds = Math.floor(cavities);
  const shots = Math.floor(shortsPerMin);
  if (moulds <= 0 || shots <= 0) return EMPTY_MACHINE_OUTPUT;

  const totalShorts = Math.floor(shots * 60 * hours);
  const totalPieces = totalShorts * moulds;

  return {
    totalShorts,
    totalPieces,
    piecesPerHour: shots * 60 * moulds,
    shortsPerHour: shots * 60,
  };
}

// ---------------------------------------------------------------------------
// Material needed for a target (added for the web app)
// ---------------------------------------------------------------------------

export type MaterialNeededInput = {
  /** Finished (good) pieces you want. */
  pieces: number;
  /** Weight of one finished piece, in grams. */
  pieceWeightG: number;
  /** Wastage percentage, e.g. 3 for 3%. */
  wastagePct: number;
};

/**
 * Kilograms of raw material required to net `pieces` good pieces.
 *
 * `pieces × pieceWeightG` is the weight of the good output; dividing by the
 * usable share (1 − wastage) accounts for material lost during the run.
 */
export function calculateMaterialNeeded({
  pieces,
  pieceWeightG,
  wastagePct,
}: MaterialNeededInput): number {
  if (!isPositive(pieces) || !isPositive(pieceWeightG)) return 0;

  // 100% wastage can never produce a good piece, so the material needed is
  // unbounded. Report zero instead of a misleadingly huge number.
  if (Number.isFinite(wastagePct) && wastagePct >= 100) return 0;

  const usableShare = 1 - clampWastagePct(wastagePct) / 100;
  if (usableShare <= 0) return 0;

  return (pieces * pieceWeightG) / 1000 / usableShare;
}

// ---------------------------------------------------------------------------
// Whole-shot material plan (added for the web app)
// ---------------------------------------------------------------------------

export type ShotPlanInput = {
  /** Full sheet or shot weight before cutting, in grams. */
  shotWeightG: number;
  /** Mould cavities, i.e. finished pieces per complete shot. */
  cavities: number;
  /** Weight of one finished (trimmed) piece, in grams. */
  finishedWeightG: number;
  /** Extra rejected pieces as a percentage of gross output. */
  rejectPct: number;
};

export type ShotPlanResult = {
  /** True when the inputs are usable and the pieces fit the sheet. */
  valid: boolean;
  /** True when cavities × finished weight is heavier than the sheet. */
  finishedExceedsShot: boolean;
  /** Complete shots that fit in the material. */
  shots: number;
  /** Pieces moulded, before rejects. */
  grossPieces: number;
  /** Pieces rejected by the extra rejection percentage. */
  rejectedPieces: number;
  /** Good pieces left after rejects. */
  finishedPieces: number;
  /** Weight of the good pieces, in grams. */
  finishedProductG: number;
  /** Weight of the good pieces from one shot, in grams. */
  finishedWeightPerShotG: number;
  /** Runner scrap from one shot, in grams. */
  runnerScrapPerShotG: number;
  /** Runner scrap across every shot, in grams. */
  runnerScrapG: number;
  /** Weight of the rejected pieces, in grams. */
  rejectedWeightG: number;
  /** Runner scrap + rejected pieces, in grams. Leftover is not included. */
  totalWastageG: number;
  /** Raw material left after the last complete shot, in grams. */
  leftoverMaterialG: number;
  /** Raw material consumed by the complete shots, in grams. */
  materialUsedG: number;
  /** Good output as a percentage of the raw material supplied. */
  yieldPct: number;
};

const EMPTY_SHOT_PLAN: ShotPlanResult = {
  valid: false,
  finishedExceedsShot: false,
  shots: 0,
  grossPieces: 0,
  rejectedPieces: 0,
  finishedPieces: 0,
  finishedProductG: 0,
  finishedWeightPerShotG: 0,
  runnerScrapPerShotG: 0,
  runnerScrapG: 0,
  rejectedWeightG: 0,
  totalWastageG: 0,
  leftoverMaterialG: 0,
  materialUsedG: 0,
  yieldPct: 0,
};

function buildShotPlan(
  shots: number,
  { shotWeightG, cavities, finishedWeightG, rejectPct }: ShotPlanInput,
  rawMaterialG: number,
): ShotPlanResult {
  const moulds = Math.floor(cavities);
  const finishedWeightPerShotG = moulds * finishedWeightG;

  // A sheet cannot produce pieces that weigh more than the sheet itself.
  if (finishedWeightPerShotG > shotWeightG + 1e-9) {
    return { ...EMPTY_SHOT_PLAN, finishedExceedsShot: true };
  }

  const grossPieces = shots * moulds;
  const rejectedPieces = Math.min(
    grossPieces,
    Math.floor((grossPieces * clampWastagePct(rejectPct)) / 100 + 1e-9),
  );
  const finishedPieces = grossPieces - rejectedPieces;
  const runnerScrapPerShotG = Math.max(shotWeightG - finishedWeightPerShotG, 0);
  const runnerScrapG = shots * runnerScrapPerShotG;
  const rejectedWeightG = rejectedPieces * finishedWeightG;
  const finishedProductG = finishedPieces * finishedWeightG;
  const totalWastageG = runnerScrapG + rejectedWeightG;
  const materialUsedG = shots * shotWeightG;
  const leftoverMaterialG = Math.max(rawMaterialG - materialUsedG, 0);

  return {
    valid: true,
    finishedExceedsShot: false,
    shots,
    grossPieces,
    rejectedPieces,
    finishedPieces,
    finishedProductG,
    finishedWeightPerShotG,
    runnerScrapPerShotG,
    runnerScrapG,
    rejectedWeightG,
    totalWastageG,
    leftoverMaterialG,
    materialUsedG,
    yieldPct: rawMaterialG > 0 ? (finishedProductG / rawMaterialG) * 100 : 0,
  };
}

function usableShotInputs({
  shotWeightG,
  cavities,
  finishedWeightG,
}: ShotPlanInput): boolean {
  return (
    isPositive(shotWeightG) &&
    isPositive(cavities) &&
    isPositive(finishedWeightG) &&
    Math.floor(cavities) > 0
  );
}

/**
 * Plans complete shots from a known amount of raw material.
 *
 * Only whole shots are counted, so the result matches what the machine can
 * actually run. Runner scrap and leftover material are reported separately.
 */
export function calculateShotPlan({
  materialG,
  ...input
}: ShotPlanInput & { materialG: number }): ShotPlanResult {
  if (!isPositive(materialG) || !usableShotInputs(input)) {
    return EMPTY_SHOT_PLAN;
  }

  // The epsilon keeps exact divisions (e.g. 720 ÷ 72) from rounding down.
  const shots = Math.floor(materialG / input.shotWeightG + 1e-9);
  if (shots <= 0) return EMPTY_SHOT_PLAN;

  return buildShotPlan(shots, input, materialG);
}

/**
 * Finds the smallest number of complete shots that nets `targetPieces` good
 * pieces, then reports the material and wastage for those shots.
 */
export function calculateShotPlanForTarget({
  targetPieces,
  ...input
}: ShotPlanInput & { targetPieces: number }): ShotPlanResult {
  if (!isPositive(targetPieces) || !usableShotInputs(input)) {
    return EMPTY_SHOT_PLAN;
  }

  const goodShare = 1 - clampWastagePct(input.rejectPct) / 100;
  if (goodShare <= 0) return EMPTY_SHOT_PLAN;

  const moulds = Math.floor(input.cavities);
  const shots = Math.ceil(targetPieces / (moulds * goodShare) - 1e-9);
  if (!Number.isFinite(shots) || shots <= 0) return EMPTY_SHOT_PLAN;

  // Rounded-up shots are the material order, so nothing is left over.
  return buildShotPlan(shots, input, shots * input.shotWeightG);
}

// ---------------------------------------------------------------------------
// Production time (desktop app: Production Time Calculator)
// ---------------------------------------------------------------------------

export type ProductionTimeInput = {
  /** Pieces already produced in the measured sample. */
  producedPieces: number;
  /** Hours the sample took. */
  producedHours: number;
  /** Pieces still required. */
  targetPieces: number;
  /** Running hours available per working day. */
  workHoursPerDay: number;
};

export type ProductionTimeResult = {
  ratePerHour: number;
  totalHoursNeeded: number;
  /** Exact days, including the fraction. */
  totalDaysNeeded: number;
  /** Whole working days. */
  daysNeeded: number;
  /** Hours left over after the whole days. */
  remainingHours: number;
};

const EMPTY_PRODUCTION_TIME: ProductionTimeResult = {
  ratePerHour: 0,
  totalHoursNeeded: 0,
  totalDaysNeeded: 0,
  daysNeeded: 0,
  remainingHours: 0,
};

export function calculateProductionTime({
  producedPieces,
  producedHours,
  targetPieces,
  workHoursPerDay,
}: ProductionTimeInput): ProductionTimeResult {
  if (
    !isPositive(producedPieces) ||
    !isPositive(producedHours) ||
    !isPositive(targetPieces) ||
    !isPositive(workHoursPerDay)
  ) {
    return EMPTY_PRODUCTION_TIME;
  }

  const ratePerHour = producedPieces / producedHours;
  if (!isPositive(ratePerHour)) return EMPTY_PRODUCTION_TIME;

  const totalHoursNeeded = targetPieces / ratePerHour;
  const totalDaysNeeded = totalHoursNeeded / workHoursPerDay;

  // The epsilon keeps 2.999999999 from being reported as 2 days 8 hours.
  const daysNeeded = Math.floor(totalDaysNeeded + 1e-9);
  const remainingHours = Math.max(0, (totalDaysNeeded - daysNeeded) * workHoursPerDay);

  return {
    ratePerHour,
    totalHoursNeeded,
    totalDaysNeeded,
    daysNeeded,
    remainingHours,
  };
}

// ---------------------------------------------------------------------------
// Cost per piece (desktop app: Cost Calculator)
// ---------------------------------------------------------------------------

export type CostInput = {
  /** Raw material price in ₹ per kg. */
  materialPrice: number;
  /** Weight of one finished piece (tray), in grams. */
  trayWeight: number;
  /** Weight of one sheet, in grams. */
  sheetWeight: number;
  /** Scrap buy-back price in ₹ per kg. */
  scrapPrice: number;
  /** Conversion charge as a percentage of the raw material cost. */
  conversionPercent: number;
  /** Number of cavities on the sheet. */
  cavities: number;
  /** Finished pieces packed per carton. */
  piecesPerCarton: number;
  /** Carton price in ₹. */
  cartonPrice: number;
};

export type CostResult = {
  /** True when the essential inputs are usable. */
  valid: boolean;
  /** Raw material cost of one sheet. */
  rawMaterial: number;
  /** Conversion charge for one sheet. */
  conversion: number;
  /** Raw material + conversion, before scrap credit. */
  costWithRawAndConversion: number;
  /** Total weight of the pieces on the sheet, in grams. */
  totalTrayWeight: number;
  /** Scrap weight left on the sheet, in grams. */
  scrapWeight: number;
  /** Value of the scrap, in ₹. */
  scrapValue: number;
  /** Net material + conversion + scrap credit per piece. */
  costPerPiece: number;
  /** Carton cost per piece. */
  cartonPerPiece: number;
  /** Final cost per piece. */
  finalCost: number;
};

const EMPTY_COST: CostResult = {
  valid: false,
  rawMaterial: 0,
  conversion: 0,
  costWithRawAndConversion: 0,
  totalTrayWeight: 0,
  scrapWeight: 0,
  scrapValue: 0,
  costPerPiece: 0,
  cartonPerPiece: 0,
  finalCost: 0,
};

export function calculateCost({
  materialPrice,
  trayWeight,
  sheetWeight,
  scrapPrice,
  conversionPercent,
  cavities,
  piecesPerCarton,
  cartonPrice,
}: CostInput): CostResult {
  if (
    !isPositive(materialPrice) ||
    !isPositive(sheetWeight) ||
    !isPositive(cavities) ||
    !isPositive(piecesPerCarton) ||
    !isPositive(cartonPrice) ||
    !isNonNegative(trayWeight) ||
    !isNonNegative(scrapPrice) ||
    !isNonNegative(conversionPercent)
  ) {
    return EMPTY_COST;
  }

  const moulds = Math.floor(cavities);
  if (moulds <= 0) return EMPTY_COST;

  const rawMaterial = (sheetWeight * materialPrice) / 1000;
  const conversion = (rawMaterial * conversionPercent) / 100;
  const costWithRawAndConversion = rawMaterial + conversion;
  const totalTrayWeight = trayWeight * moulds;
  const scrapWeight = Math.max(sheetWeight - totalTrayWeight, 0);
  const scrapValue = (scrapWeight * scrapPrice) / 1000;
  const costPerPiece = (costWithRawAndConversion - scrapValue) / moulds;
  const cartonPerPiece = cartonPrice / piecesPerCarton;

  return {
    valid: true,
    rawMaterial,
    conversion,
    costWithRawAndConversion,
    totalTrayWeight,
    scrapWeight,
    scrapValue,
    costPerPiece,
    cartonPerPiece,
    finalCost: costPerPiece + cartonPerPiece,
  };
}
