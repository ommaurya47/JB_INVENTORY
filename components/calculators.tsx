"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  calculateCost,
  calculateMachineOutput,
  calculateMaterialNeeded,
  calculateProductionTime,
  calculateShotPlan,
  calculateShotPlanForTarget,
} from "@/lib/calculators";
import { formatINR, formatNumber } from "@/lib/format";

export type CalculatorProduct = {
  id: number;
  name: string;
  variants: {
    micron: number;
    weightG: number;
    salePrice: number | null;
    wholesalePrice: number | null;
  }[];
};

type TabKey = "material" | "machine" | "time" | "cost";

const TABS: { key: TabKey; label: string; detail: string }[] = [
  { key: "material", label: "Material plan", detail: "Kg ↔ pieces" },
  { key: "machine", label: "Machine output", detail: "Cavities × shots" },
  { key: "time", label: "Time plan", detail: "Days and hours" },
  { key: "cost", label: "Cost per piece", detail: "Sheet and carton" },
];

function num(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

const preciseNumber = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 3,
});

/** Formats grams as grams or kilograms without hiding small leftovers. */
function formatWeight(grams: number, unit: "g" | "kg"): string {
  return `${preciseNumber.format(unit === "kg" ? grams / 1000 : grams)} ${unit}`;
}

function variantKey(productId: number, micron: number): string {
  return `${productId}:${micron}`;
}

function Field({
  label,
  hint,
  className = "",
  children,
}: {
  label: string;
  hint?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
}

function Result({
  label,
  value,
  unit,
  hint,
}: {
  label: string;
  value: string;
  unit?: string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1.5 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
        {value}
        {unit ? <span className="ml-1 text-sm font-medium text-slate-500">{unit}</span> : null}
      </p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

function Highlight({
  label,
  value,
  unit,
  hint,
  tone = "emerald",
}: {
  label: string;
  value: string;
  unit: string;
  hint: ReactNode;
  tone?: "emerald" | "amber";
}) {
  const box =
    tone === "amber" ? "border-amber-200 bg-amber-50/70" : "border-emerald-200 bg-emerald-50/70";
  const title = tone === "amber" ? "text-amber-700" : "text-emerald-700";
  const detail = tone === "amber" ? "text-amber-800" : "text-slate-600";

  return (
    <div className={`rounded-xl border p-5 ${box}`}>
      <p className={`text-xs font-semibold uppercase tracking-[0.14em] ${title}`}>{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight text-slate-900">
        {value} <span className="text-base font-medium text-slate-500">{unit}</span>
      </p>
      <p className={`mt-1 text-xs ${detail}`}>{hint}</p>
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
      {children}
    </p>
  );
}

export function Calculators({
  products,
  defaultWastagePct,
}: {
  products: CalculatorProduct[];
  defaultWastagePct: number;
}) {
  const [tab, setTab] = useState<TabKey>("material");

  // Shared across the product-based tabs.
  const [productKey, setProductKey] = useState("");
  const [pieceWeight, setPieceWeight] = useState("");
  const [wastage, setWastage] = useState(String(defaultWastagePct));

  // Material plan
  const [materialMode, setMaterialMode] = useState<"material" | "target">("material");
  const [materialWeight, setMaterialWeight] = useState("");
  const [materialUnit, setMaterialUnit] = useState<"kg" | "ton">("kg");
  const [targetPieces, setTargetPieces] = useState("");
  const [planSheetWeight, setPlanSheetWeight] = useState("");
  const [planCavities, setPlanCavities] = useState("");
  const [planFinishedWeight, setPlanFinishedWeight] = useState("");
  const [planWastage, setPlanWastage] = useState("0");

  // Machine output
  const [cavities, setCavities] = useState("");
  const [shortsPerMin, setShortsPerMin] = useState("");
  const [hours, setHours] = useState("");

  // Time plan
  const [producedPieces, setProducedPieces] = useState("");
  const [producedHours, setProducedHours] = useState("");
  const [timeTargetPieces, setTimeTargetPieces] = useState("");
  const [workHoursPerDay, setWorkHoursPerDay] = useState("8");

  // Cost per piece
  const [materialPrice, setMaterialPrice] = useState("");
  const [trayWeight, setTrayWeight] = useState("");
  const [sheetWeight, setSheetWeight] = useState("");
  const [scrapPrice, setScrapPrice] = useState("");
  const [conversionPercent, setConversionPercent] = useState("");
  const [costCavities, setCostCavities] = useState("");
  const [piecesPerCarton, setPiecesPerCarton] = useState("");
  const [cartonPrice, setCartonPrice] = useState("");

  const variants = useMemo(
    () =>
      products.flatMap((product) =>
        product.variants.map((variant) => ({
          key: variantKey(product.id, variant.micron),
          productName: product.name,
          ...variant,
        })),
      ),
    [products],
  );

  const selectedVariant = variants.find((variant) => variant.key === productKey);
  const pieceWeightNumber = num(pieceWeight);
  const planSheetWeightNumber = num(planSheetWeight);
  const planCavitiesNumber = num(planCavities);
  const planFinishedWeightNumber = num(planFinishedWeight);

  const wastageNumber = num(wastage);

  const materialWeightKg =
    materialUnit === "ton" ? num(materialWeight) * 1000 : num(materialWeight);

  // Sheet mode counts whole shots, so runner scrap and leftover material are
  // never spread across pieces the machine cannot actually make.
  const shotPlan = calculateShotPlan({
    materialG: materialWeightKg * 1000,
    shotWeightG: planSheetWeightNumber,
    cavities: planCavitiesNumber,
    finishedWeightG: planFinishedWeightNumber,
    rejectPct: num(planWastage),
  });

  const shotTargetPlan = calculateShotPlanForTarget({
    targetPieces: num(targetPieces),
    shotWeightG: planSheetWeightNumber,
    cavities: planCavitiesNumber,
    finishedWeightG: planFinishedWeightNumber,
    rejectPct: num(planWastage),
  });

  const piecesFromMaterial = shotPlan.finishedPieces;
  const materialForTarget = shotTargetPlan.materialUsedG / 1000;

  const machine = calculateMachineOutput({
    cavities: num(cavities),
    shortsPerMin: num(shortsPerMin),
    hours: num(hours),
  });

  const machineMaterial = calculateMaterialNeeded({
    pieces: machine.totalPieces,
    pieceWeightG: pieceWeightNumber,
    wastagePct: wastageNumber,
  });

  const time = calculateProductionTime({
    producedPieces: num(producedPieces),
    producedHours: num(producedHours),
    targetPieces: num(timeTargetPieces),
    workHoursPerDay: num(workHoursPerDay),
  });

  const costPiecesPerCarton = num(piecesPerCarton);
  const cost = calculateCost({
    materialPrice: num(materialPrice),
    trayWeight: num(trayWeight),
    sheetWeight: num(sheetWeight),
    scrapPrice: num(scrapPrice),
    conversionPercent: num(conversionPercent),
    cavities: num(costCavities),
    piecesPerCarton: costPiecesPerCarton,
    cartonPrice: num(cartonPrice),
  });

  function onProductChange(value: string) {
    setProductKey(value);
    const variant = variants.find((item) => item.key === value);
    if (variant) {
      setPieceWeight(String(variant.weightG));
      setPlanFinishedWeight(String(variant.weightG));
    }
  }

  const productOptions = variants.length > 0 && (
    <Field
      label="Product (optional)"
      hint={
        selectedVariant
          ? `${selectedVariant.productName} · ${selectedVariant.micron} µm · ${formatNumber(selectedVariant.weightG)} g per finished piece`
          : "Pick a product to fill the finished weight, or type a weight below."
      }
    >
      <select
        value={productKey}
        onChange={(event) => onProductChange(event.target.value)}
        className="field mt-1.5"
        aria-label="Product variant"
      >
        <option value="">Manual piece weight</option>
        {variants.map((variant) => (
          <option key={variant.key} value={variant.key}>
            {variant.productName} · {variant.micron} µm · {formatNumber(variant.weightG)} g
          </option>
        ))}
      </select>
    </Field>
  );

  return (
    <div className="space-y-6">
      <div className="card overflow-hidden">
        <div className="grid gap-1 border-b border-slate-200 bg-slate-50/70 p-2 sm:grid-cols-4">
          {TABS.map((item) => {
            const active = item.key === tab;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                aria-pressed={active}
                className={`rounded-lg px-3 py-2.5 text-left transition ${
                  active
                    ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200"
                    : "text-slate-600 hover:bg-white/60 hover:text-slate-900"
                }`}
              >
                <span className="block text-sm font-semibold">{item.label}</span>
                <span className="block text-xs text-slate-500">{item.detail}</span>
              </button>
            );
          })}
        </div>

        <div className="p-5 sm:p-6">
          {/* ----------------------------------------------------------------
              Material plan
          ---------------------------------------------------------------- */}
          {tab === "material" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  How much will this material make?
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  Work in either direction: material weight to finished pieces, or a target
                  piece count back to the material you need.
                </p>
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
                {(
                  [
                    { key: "material", label: "Material → pieces" },
                    { key: "target", label: "Target → material" },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setMaterialMode(option.key)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                      materialMode === option.key
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              <p className="text-xs text-slate-500">
                Counts whole shots, so runner scrap and leftover material are exact.
              </p>

              <div className="grid gap-5 md:grid-cols-2">
                {productOptions}

                <Field
                  label="Sheet / shot weight (g)"
                  hint="Full sheet or shot weight before cutting, including runner scrap."
                >
                  <input
                    type="number"
                    min="0.001"
                    step="0.001"
                    value={planSheetWeight}
                    onChange={(event) => setPlanSheetWeight(event.target.value)}
                    placeholder="e.g. 72"
                    className="field mt-1.5"
                    aria-label="Sheet weight in grams"
                  />
                </Field>

                <Field
                  label="Cavities"
                  hint={
                    planCavitiesNumber >= 1 &&
                    planFinishedWeightNumber > 0 &&
                    planSheetWeightNumber > 0
                      ? `${formatNumber(planCavitiesNumber)} × ${formatNumber(planFinishedWeightNumber)} g = ${formatWeight(planCavitiesNumber * planFinishedWeightNumber, "g")} finished · ${formatWeight(Math.max(planSheetWeightNumber - planCavitiesNumber * planFinishedWeightNumber, 0), "g")} runner scrap per shot`
                      : "Finished pieces cut from one shot."
                  }
                >
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={planCavities}
                    onChange={(event) => setPlanCavities(event.target.value)}
                    placeholder="e.g. 4"
                    className="field mt-1.5"
                    aria-label="Sheet cavities"
                  />
                </Field>

                <Field
                  label="Finished weight per piece (g)"
                  hint="Weight of one good piece after trimming, without the runner scrap."
                >
                  <input
                    type="number"
                    min="0.001"
                    step="0.001"
                    value={planFinishedWeight}
                    onChange={(event) => setPlanFinishedWeight(event.target.value)}
                    placeholder="e.g. 12.5"
                    className="field mt-1.5"
                    aria-label="Finished weight per piece in grams"
                  />
                </Field>

                <Field
                  label="Wastage %"
                  hint="Extra rejected pieces only. Runner scrap is counted separately. Use 0 for none."
                >
                  <input
                    type="number"
                    min="0"
                    max="99.99"
                    step="0.01"
                    value={planWastage}
                    onChange={(event) => setPlanWastage(event.target.value)}
                    className="field mt-1.5"
                    aria-label="Wastage percentage"
                  />
                </Field>

                {materialMode === "material" ? (
                  <Field
                    label="Material weight"
                    hint={
                      materialWeightKg > 0
                        ? `${formatNumber(materialWeightKg)} kg of raw material`
                        : "1 ton = 1,000 kg."
                    }
                  >
                    <span className="mt-1.5 flex gap-2">
                      <input
                        type="number"
                        min="0.001"
                        step="0.001"
                        value={materialWeight}
                        onChange={(event) => setMaterialWeight(event.target.value)}
                        placeholder="e.g. 500"
                        className="field"
                        aria-label="Material weight"
                      />
                      <select
                        value={materialUnit}
                        onChange={(event) =>
                          setMaterialUnit(event.target.value as "kg" | "ton")
                        }
                        className="field w-28"
                        aria-label="Material weight unit"
                      >
                        <option value="kg">kg</option>
                        <option value="ton">ton</option>
                      </select>
                    </span>
                  </Field>
                ) : (
                  <Field
                    label="Target finished pieces"
                    hint="How many good pieces you need to make."
                  >
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={targetPieces}
                      onChange={(event) => setTargetPieces(event.target.value)}
                      placeholder="e.g. 50000"
                      className="field mt-1.5"
                      aria-label="Target finished pieces"
                    />
                  </Field>
                )}
              </div>

              {(shotPlan.finishedExceedsShot || shotTargetPlan.finishedExceedsShot) && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  Finished pieces weigh{" "}
                  {formatWeight(planCavitiesNumber * planFinishedWeightNumber, "g")} per shot, more
                  than the {formatWeight(planSheetWeightNumber, "g")} sheet. Check the cavities or
                  the finished weight per piece.
                </p>
              )}

              {materialMode === "material" ? (
                <Highlight
                  label="Finished pieces"
                  value={formatNumber(piecesFromMaterial)}
                  unit="pieces"
                  hint={
                    shotPlan.valid
                      ? `${formatNumber(shotPlan.shots)} complete shots × ${formatNumber(planCavitiesNumber)} cavities, less ${formatNumber(num(planWastage))}% rejects`
                      : "Enter the material weight, sheet weight, cavities and finished weight to see the output."
                  }
                />
              ) : (
                <Highlight
                  label="Material needed"
                  value={formatNumber(materialForTarget)}
                  unit="kg"
                  hint={
                    shotTargetPlan.valid
                      ? `${formatNumber(shotTargetPlan.shots)} complete shots × ${formatWeight(planSheetWeightNumber, "g")}, including ${formatNumber(num(planWastage))}% rejects`
                      : "Enter a target, sheet weight, cavities and finished weight to see the material required."
                  }
                />
              )}

              {shotPlan.valid && materialMode === "material" && (
                <>
                  <Highlight
                    label="Total wastage"
                    value={preciseNumber.format(shotPlan.totalWastageG / 1000)}
                    unit="kg"
                    tone="amber"
                    hint={
                      shotPlan.rejectedPieces > 0
                        ? `${formatNumber(shotPlan.shots)} shots × ${formatWeight(shotPlan.runnerScrapPerShotG, "g")} runner scrap + ${formatWeight(shotPlan.rejectedWeightG, "kg")} rejects`
                        : `${formatNumber(shotPlan.shots)} shots × ${formatWeight(shotPlan.runnerScrapPerShotG, "g")} runner scrap. Rejects are not included.`
                    }
                  />

                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <Result
                      label="Complete shots"
                      value={formatNumber(shotPlan.shots)}
                      hint="Only whole shots are counted."
                    />
                    <Result
                      label="Finished product"
                      value={formatWeight(shotPlan.finishedProductG, "kg")}
                      hint={`${formatNumber(shotPlan.finishedPieces)} pieces × ${formatNumber(planFinishedWeightNumber)} g`}
                    />
                    <Result
                      label="Wastage per shot"
                      value={formatWeight(shotPlan.runnerScrapPerShotG, "g")}
                      hint={`${formatWeight(shotPlan.finishedWeightPerShotG, "g")} finished from a ${formatWeight(planSheetWeightNumber, "g")} shot`}
                    />
                    <Result
                      label="Rejected pieces"
                      value={formatNumber(shotPlan.rejectedPieces)}
                      hint={
                        shotPlan.rejectedPieces > 0
                          ? `${formatWeight(shotPlan.rejectedWeightG, "kg")} of rejects`
                          : "No extra rejection."
                      }
                    />
                    <Result
                      label="Leftover material"
                      value={formatWeight(shotPlan.leftoverMaterialG, "kg")}
                      hint="Raw material after the last complete shot."
                    />
                    <Result
                      label="Yield"
                      value={`${preciseNumber.format(shotPlan.yieldPct)}%`}
                      hint="Finished product ÷ raw material supplied."
                    />
                  </div>

                  <Note>
                    {formatWeight(shotPlan.finishedProductG, "kg")} finished +{" "}
                    {formatWeight(shotPlan.totalWastageG, "kg")} wastage +{" "}
                    {formatWeight(shotPlan.leftoverMaterialG, "kg")} leftover ={" "}
                    {formatWeight(materialWeightKg * 1000, "kg")} of raw material. Total wastage
                    is runner scrap plus rejected pieces; leftover material is not counted as
                    wastage.
                  </Note>
                </>
              )}

              {shotTargetPlan.valid && materialMode === "target" && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <Result
                      label="Complete shots"
                      value={formatNumber(shotTargetPlan.shots)}
                      hint="Smallest whole-shot run that meets the target."
                    />
                    <Result
                      label="Finished pieces"
                      value={formatNumber(shotTargetPlan.finishedPieces)}
                      hint={`Target was ${formatNumber(num(targetPieces))} pieces.`}
                    />
                    <Result
                      label="Finished product"
                      value={formatWeight(shotTargetPlan.finishedProductG, "kg")}
                      hint={`${formatNumber(shotTargetPlan.finishedPieces)} pieces × ${formatNumber(planFinishedWeightNumber)} g`}
                    />
                    <Result
                      label="Total wastage"
                      value={formatWeight(shotTargetPlan.totalWastageG, "kg")}
                      hint="Runner scrap plus rejected pieces."
                    />
                    <Result
                      label="Wastage per shot"
                      value={formatWeight(shotTargetPlan.runnerScrapPerShotG, "g")}
                      hint={`${formatWeight(shotTargetPlan.finishedWeightPerShotG, "g")} finished from a ${formatWeight(planSheetWeightNumber, "g")} shot`}
                    />
                    <Result
                      label="Yield"
                      value={`${preciseNumber.format(shotTargetPlan.yieldPct)}%`}
                      hint="Finished product ÷ raw material supplied."
                    />
                  </div>

                  <Note>
                    {formatNumber(shotTargetPlan.shots)} complete shots ×{" "}
                    {formatWeight(planSheetWeightNumber, "g")} ={" "}
                    {formatWeight(shotTargetPlan.materialUsedG, "kg")} of raw material. Runner
                    scrap is {formatWeight(shotTargetPlan.runnerScrapG, "kg")} and rejects are{" "}
                    {formatWeight(shotTargetPlan.rejectedWeightG, "kg")}.
                  </Note>
                </>
              )}

              <Note>
                Sheet mode counts complete shots. Total wastage is runner scrap plus rejected
                pieces; leftover raw material is shown separately.
              </Note>
            </div>
          )}

          {/* ----------------------------------------------------------------
              Machine output
          ---------------------------------------------------------------- */}
          {tab === "machine" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  What will the machine produce?
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  Based on the moulding machine calculator from your desktop app: cavities ×
                  shots per minute × running hours.
                </p>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                {productOptions}

                <Field label="Piece weight (g)" hint="Used to convert the output into material.">
                  <input
                    type="number"
                    min="0.001"
                    step="0.001"
                    value={pieceWeight}
                    onChange={(event) => setPieceWeight(event.target.value)}
                    placeholder="e.g. 12"
                    className="field mt-1.5"
                    aria-label="Piece weight in grams"
                  />
                </Field>

                <Field label="Cavities" hint="Number of pieces per shot.">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={cavities}
                    onChange={(event) => setCavities(event.target.value)}
                    placeholder="e.g. 8"
                    className="field mt-1.5"
                    aria-label="Cavities"
                  />
                </Field>

                <Field label="Shots per minute" hint="Machine cycles per minute.">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={shortsPerMin}
                    onChange={(event) => setShortsPerMin(event.target.value)}
                    placeholder="e.g. 12"
                    className="field mt-1.5"
                    aria-label="Shots per minute"
                  />
                </Field>

                <Field label="Running hours" hint="Decimals allowed, e.g. 7.5.">
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={hours}
                    onChange={(event) => setHours(event.target.value)}
                    placeholder="e.g. 10"
                    className="field mt-1.5"
                    aria-label="Running hours"
                  />
                </Field>

                <Field label="Wastage %" hint="Used for the material estimate only.">
                  <input
                    type="number"
                    min="0"
                    max="99.99"
                    step="0.01"
                    value={wastage}
                    onChange={(event) => setWastage(event.target.value)}
                    className="field mt-1.5"
                    aria-label="Wastage percentage"
                  />
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Result label="Total shots" value={formatNumber(machine.totalShorts)} hint="Cycles" />
                <Result
                  label="Pieces per hour"
                  value={formatNumber(machine.piecesPerHour)}
                  hint="At full speed"
                />
                <Result
                  label="Material needed"
                  value={formatNumber(machineMaterial)}
                  unit="kg"
                  hint={
                    machineMaterial > 0
                      ? `${formatNumber(machineMaterial / 1000)} tons including wastage`
                      : "Add a piece weight"
                  }
                />
                <Result
                  label="Running time"
                  value={formatNumber(num(hours))}
                  unit="hrs"
                  hint={`${formatNumber(machine.shortsPerHour)} shots per hour`}
                />
              </div>

              <Highlight
                label="Total pieces"
                value={formatNumber(machine.totalPieces)}
                unit="pieces"
                hint={
                  machine.totalPieces > 0
                    ? `${formatNumber(num(cavities))} cavities × ${formatNumber(machine.totalShorts)} shots`
                    : "Enter cavities, shots per minute and hours to see the output."
                }
              />

              <Note>
                The output is theoretical machine capacity. Record the real count on the production
                form so finished stock reflects what actually came out.
              </Note>
            </div>
          )}

          {/* ----------------------------------------------------------------
              Time plan
          ---------------------------------------------------------------- */}
          {tab === "time" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  How long will the target take?
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  Enter a measured sample from the machine, then the pieces you still need.
                </p>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <Field label="Pieces produced in the sample" hint="From one run or shift.">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={producedPieces}
                    onChange={(event) => setProducedPieces(event.target.value)}
                    placeholder="e.g. 5000"
                    className="field mt-1.5"
                    aria-label="Pieces produced in the sample"
                  />
                </Field>

                <Field label="Sample hours" hint="How long that sample took.">
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={producedHours}
                    onChange={(event) => setProducedHours(event.target.value)}
                    placeholder="e.g. 10"
                    className="field mt-1.5"
                    aria-label="Sample hours"
                  />
                </Field>

                <Field label="Target pieces" hint="Pieces still needed.">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={timeTargetPieces}
                    onChange={(event) => setTimeTargetPieces(event.target.value)}
                    placeholder="e.g. 20000"
                    className="field mt-1.5"
                    aria-label="Target pieces"
                  />
                </Field>

                <Field label="Working hours per day" hint="Running hours available each day.">
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={workHoursPerDay}
                    onChange={(event) => setWorkHoursPerDay(event.target.value)}
                    className="field mt-1.5"
                    aria-label="Working hours per day"
                  />
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <Result
                  label="Rate"
                  value={formatNumber(time.ratePerHour)}
                  unit="pcs/hr"
                  hint="From the sample"
                />
                <Result
                  label="Total hours needed"
                  value={formatNumber(time.totalHoursNeeded)}
                  unit="hrs"
                  hint={`${formatNumber(time.totalDaysNeeded)} working days`}
                />
                <Result
                  label="At this rate"
                  value={`${formatNumber(time.daysNeeded)}d`}
                  hint={`${formatNumber(time.remainingHours)} hours on the last day`}
                />
              </div>

              <Highlight
                label="Time to finish"
                value={`${formatNumber(time.daysNeeded)} days`}
                unit={`${formatNumber(time.remainingHours)} hrs`}
                hint={
                  time.daysNeeded > 0 || time.remainingHours > 0
                    ? `${formatNumber(time.totalHoursNeeded)} running hours at ${formatNumber(time.ratePerHour)} pieces per hour`
                    : "Enter the sample and target to estimate the time."
                }
              />

              <Note>
                The last day can be shorter than a full shift. Add changeovers, maintenance and
                breaks on top of this estimate.
              </Note>
            </div>
          )}

          {/* ----------------------------------------------------------------
              Cost per piece
          ---------------------------------------------------------------- */}
          {tab === "cost" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  What does one piece cost?
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  Material and conversion, less scrap credit, plus the carton share.
                </p>
              </div>

              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                <Field label="Material price (₹/kg)">
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={materialPrice}
                    onChange={(event) => setMaterialPrice(event.target.value)}
                    placeholder="e.g. 100"
                    className="field mt-1.5"
                    aria-label="Material price per kg"
                  />
                </Field>

                <Field label="Sheet weight (g)" hint="Weight of one moulded sheet.">
                  <input
                    type="number"
                    min="0.001"
                    step="0.001"
                    value={sheetWeight}
                    onChange={(event) => setSheetWeight(event.target.value)}
                    placeholder="e.g. 100"
                    className="field mt-1.5"
                    aria-label="Sheet weight in grams"
                  />
                </Field>

                <Field label="Tray weight (g)" hint="Weight of one finished piece.">
                  <input
                    type="number"
                    min="0"
                    step="0.001"
                    value={trayWeight}
                    onChange={(event) => setTrayWeight(event.target.value)}
                    placeholder="e.g. 10"
                    className="field mt-1.5"
                    aria-label="Tray weight in grams"
                  />
                </Field>

                <Field label="Cavities" hint="Pieces from one sheet.">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={costCavities}
                    onChange={(event) => setCostCavities(event.target.value)}
                    placeholder="e.g. 8"
                    className="field mt-1.5"
                    aria-label="Costing cavities"
                  />
                </Field>

                <Field label="Scrap price (₹/kg)" hint="What scrap is sold back for.">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={scrapPrice}
                    onChange={(event) => setScrapPrice(event.target.value)}
                    placeholder="e.g. 20"
                    className="field mt-1.5"
                    aria-label="Scrap price per kg"
                  />
                </Field>

                <Field label="Conversion %" hint="Conversion charge on material cost.">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={conversionPercent}
                    onChange={(event) => setConversionPercent(event.target.value)}
                    placeholder="e.g. 10"
                    className="field mt-1.5"
                    aria-label="Conversion percentage"
                  />
                </Field>

                <Field label="Pieces per carton">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={piecesPerCarton}
                    onChange={(event) => setPiecesPerCarton(event.target.value)}
                    placeholder="e.g. 500"
                    className="field mt-1.5"
                    aria-label="Pieces per carton"
                  />
                </Field>

                <Field label="Carton price (₹)">
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={cartonPrice}
                    onChange={(event) => setCartonPrice(event.target.value)}
                    placeholder="e.g. 250"
                    className="field mt-1.5"
                    aria-label="Carton price"
                  />
                </Field>
              </div>

              {cost.valid ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <Result
                      label="Raw material"
                      value={formatINR(cost.rawMaterial)}
                      hint="Per sheet"
                    />
                    <Result
                      label="Conversion"
                      value={formatINR(cost.conversion)}
                      hint={`${formatNumber(num(conversionPercent))}% of material`}
                    />
                    <Result
                      label="Scrap credit"
                      value={`− ${formatINR(cost.scrapValue)}`}
                      hint={`${formatNumber(cost.scrapWeight)} g scrap`}
                    />
                    <Result
                      label="Carton share"
                      value={formatINR(cost.cartonPerPiece)}
                      hint="Per piece"
                    />
                  </div>

                  <Highlight
                    label="Cost per piece"
                    value={formatINR(cost.finalCost)}
                    unit=""
                    hint={`${formatINR(cost.costPerPiece)} making + ${formatINR(cost.cartonPerPiece)} carton`}
                  />

                  <Result
                    label="Cost per carton"
                    value={formatINR(cost.finalCost * costPiecesPerCarton)}
                    hint={`${formatNumber(costPiecesPerCarton)} pieces per carton`}
                  />
                </>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
                  <p className="text-sm font-medium text-slate-900">Fill the core inputs</p>
                  <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                    Material price, sheet weight, cavities, pieces per carton and carton price are
                    needed before the cost is shown.
                  </p>
                </div>
              )}

              <Note>
                This mirrors the cost calculator in your desktop app. Scrap is counted as
                sheet weight minus the finished pieces on the sheet, so it can never be negative.
              </Note>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
