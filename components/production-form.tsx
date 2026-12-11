"use client";

import { useMemo, useState } from "react";
import { saveProductionAction } from "@/app/(app)/production/actions";
import { formatNumber } from "@/lib/format";
import { calculateProductionOutcome } from "@/lib/production-calc";

export type ProductionProductOption = {
  id: number;
  name: string;
  variants: { micron: number; weightG: number }[];
};

export type ProductionStockOption = {
  materialTypeId: number;
  materialType: string;
  micron: number;
  stockKg: number;
};

export type ProductionFormValues = {
  id: number;
  productionDate: string;
  productId: number;
  micron: number;
  materialTypeId: number;
  materialMicron: number;
  enteredWeight: number;
  enteredUnit: "kg" | "ton";
  wastagePct: number;
  shotWeightG: number | null;
  cavities: number | null;
  actualPieces: number;
  notes: string | null;
};

type Props = {
  mode: "create" | "edit";
  products: ProductionProductOption[];
  stock: ProductionStockOption[];
  defaultWastagePct: number;
  today: string;
  initial?: ProductionFormValues;
};

const stockKey = (materialTypeId: number, micron: number) => `${materialTypeId}:${micron}`;

const preciseNumber = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });

/** Keeps small leftovers visible, e.g. 0.064 kg. */
function formatWeightKg(value: number): string {
  return `${preciseNumber.format(value)} kg`;
}

function firstVariant(product: ProductionProductOption | undefined) {
  return product?.variants[0]?.micron;
}

export function ProductionForm({
  mode,
  products,
  stock,
  defaultWastagePct,
  today,
  initial,
}: Props) {
  const initialProduct =
    products.find((product) => product.id === initial?.productId) ?? products[0];

  const [productId, setProductId] = useState(
    initial ? String(initial.productId) : initialProduct ? String(initialProduct.id) : "",
  );
  const [micron, setMicron] = useState(
    initial ? String(initial.micron) : String(firstVariant(initialProduct) ?? ""),
  );
  const [materialKey, setMaterialKey] = useState(() => {
    if (initial) return stockKey(initial.materialTypeId, initial.materialMicron);
    const firstWithStock = stock.find((line) => line.stockKg > 0) ?? stock[0];
    return firstWithStock ? stockKey(firstWithStock.materialTypeId, firstWithStock.micron) : "";
  });
  const [weight, setWeight] = useState(
    initial ? String(initial.enteredWeight) : "",
  );
  const [unit, setUnit] = useState<"kg" | "ton">(initial?.enteredUnit ?? "kg");
  const [wastage, setWastage] = useState(
    initial ? String(initial.wastagePct) : String(defaultWastagePct),
  );
  const [wastageTouched, setWastageTouched] = useState(false);
  const [shotWeight, setShotWeight] = useState(
    initial?.shotWeightG != null ? String(initial.shotWeightG) : "",
  );
  const [cavities, setCavities] = useState(
    initial?.cavities != null ? String(initial.cavities) : "",
  );
  const [actualPieces, setActualPieces] = useState(
    initial ? String(initial.actualPieces) : "",
  );

  const selectedProduct = products.find((product) => String(product.id) === productId);
  const selectedVariant = selectedProduct?.variants.find(
    (variant) => String(variant.micron) === micron,
  );
  const selectedStock = stock.find(
    (line) => stockKey(line.materialTypeId, line.micron) === materialKey,
  );

  const weightNumber = Number(weight);
  const weightKg =
    Number.isFinite(weightNumber) && weightNumber > 0
      ? unit === "ton"
        ? weightNumber * 1000
        : weightNumber
      : 0;

  const wastageNumber = Number(wastage);
  const hasShotWeightInput = shotWeight.trim() !== "";
  const hasCavitiesInput = cavities.trim() !== "";
  const shotMode = hasShotWeightInput && hasCavitiesInput;
  const partialShotInputs = hasShotWeightInput !== hasCavitiesInput;

  const outcome = useMemo(
    () =>
      calculateProductionOutcome({
        materialKg: weightKg,
        pieceWeightG: selectedVariant?.weightG ?? 0,
        wastagePct: wastageNumber,
        shotWeightG: hasShotWeightInput ? Number(shotWeight) : null,
        cavities: hasCavitiesInput ? Number(cavities) : null,
      }),
    [
      weightKg,
      selectedVariant?.weightG,
      wastageNumber,
      hasShotWeightInput,
      hasCavitiesInput,
      shotWeight,
      cavities,
    ],
  );

  const calculatedPieces = outcome.calculatedPieces;
  const cavitiesNumber = Number(cavities);
  const moulds = Number.isFinite(cavitiesNumber) ? Math.floor(cavitiesNumber) : 0;
  const available = selectedStock?.stockKg ?? 0;
  const overStock = weightKg > 0 && weightKg > available + 0.0005;

  function onShotFieldChange(nextShot: string, nextCavities: string) {
    setShotWeight(nextShot);
    setCavities(nextCavities);

    // Match the calculator, which starts shot mode with no extra rejects.
    // Leave edit forms and a wastage the user already changed alone.
    if (mode === "edit" || wastageTouched) return;
    const both = nextShot.trim() !== "" && nextCavities.trim() !== "";
    if (both) {
      setWastage("0");
    } else if (nextShot.trim() === "" && nextCavities.trim() === "") {
      setWastage(String(defaultWastagePct));
    }
  }

  function onProductChange(value: string) {
    setProductId(value);
    const product = products.find((item) => String(item.id) === value);
    const nextMicron = firstVariant(product);
    setMicron(nextMicron !== undefined ? String(nextMicron) : "");
  }

  return (
    <form action={saveProductionAction} className="space-y-6">
      {mode === "edit" && initial && <input type="hidden" name="id" value={initial.id} />}

      <section className="card p-6">
        <h2 className="text-base font-semibold text-slate-900">What was produced</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Choose the product and the micron size. The piece weight comes from the product.
        </p>

        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div>
            <label htmlFor="productionDate" className="label">
              Production date
            </label>
            <input
              id="productionDate"
              name="productionDate"
              type="date"
              required
              defaultValue={initial?.productionDate ?? today}
              className="field mt-1.5"
            />
          </div>

          <div>
            <label htmlFor="productId" className="label">
              Product
            </label>
            <select
              id="productId"
              name="productId"
              required
              value={productId}
              onChange={(event) => onProductChange(event.target.value)}
              className="field mt-1.5"
            >
              {products.length === 0 && <option value="">Add a product first</option>}
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="micron" className="label">
              Product micron
            </label>
            <select
              id="micron"
              name="micron"
              required
              value={micron}
              onChange={(event) => setMicron(event.target.value)}
              className="field mt-1.5"
            >
              {!selectedProduct && <option value="">Choose a product first</option>}
              {selectedProduct?.variants.map((variant) => (
                <option key={variant.micron} value={variant.micron}>
                  {variant.micron} µm · {formatNumber(variant.weightG)} g per piece
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-500">
              {selectedVariant
                ? `1 kg makes about ${formatNumber(1000 / selectedVariant.weightG)} pieces before wastage.`
                : "Each product needs at least one micron."}
            </p>
          </div>

          <div>
            <label htmlFor="materialKey" className="label">
              Material used
            </label>
            <select
              id="materialKey"
              required
              value={materialKey}
              onChange={(event) => setMaterialKey(event.target.value)}
              className="field mt-1.5"
            >
              {stock.length === 0 && <option value="">Record material first</option>}
              {stock.map((line) => (
                <option
                  key={stockKey(line.materialTypeId, line.micron)}
                  value={stockKey(line.materialTypeId, line.micron)}
                >
                  {line.materialType} · {line.micron} µm · {formatNumber(line.stockKg)} kg
                  available
                </option>
              ))}
            </select>
            <input
              type="hidden"
              name="materialTypeId"
              value={selectedStock?.materialTypeId ?? ""}
            />
            <input
              type="hidden"
              name="materialMicron"
              value={selectedStock?.micron ?? ""}
            />
            <p className={`mt-1 text-xs ${overStock ? "text-rose-600" : "text-slate-500"}`}>
              {selectedStock
                ? overStock
                  ? `Only ${formatNumber(available)} kg is available for this material and micron.`
                  : `${formatNumber(available)} kg available before this run.`
                : "Choose a material type and micron."}
              {mode === "edit"
                ? " Stock shown already excludes this run's previous consumption."
                : ""}
            </p>
          </div>

          <div>
            <label htmlFor="weight" className="label">
              Material weight used
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="weight"
                name="weight"
                type="number"
                required
                min="0.001"
                step="0.001"
                value={weight}
                onChange={(event) => setWeight(event.target.value)}
                placeholder="e.g. 100"
                className="field"
              />
              <select
                name="unit"
                aria-label="Weight unit"
                value={unit}
                onChange={(event) => setUnit(event.target.value as "kg" | "ton")}
                className="field w-28"
              >
                <option value="kg">kg</option>
                <option value="ton">ton</option>
              </select>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {weightKg > 0
                ? `Consumes ${formatNumber(weightKg)} kg from material stock`
                : "1 ton = 1,000 kg. Stored consistently as kg."}
            </p>
          </div>

          <div>
            <label htmlFor="shotWeightG" className="label">
              Sheet / shot weight (g){" "}
              <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="shotWeightG"
              name="shotWeightG"
              type="number"
              min="0.001"
              step="0.001"
              value={shotWeight}
              onChange={(event) => onShotFieldChange(event.target.value, cavities)}
              placeholder="e.g. 72"
              className="field mt-1.5"
              aria-label="Sheet or shot weight in grams"
            />
            <p className="mt-1 text-xs text-slate-500">
              Full sheet or shot weight before cutting. Add cavities to use the Material plan
              calculator&apos;s whole-shot method.
            </p>
          </div>

          <div>
            <label htmlFor="cavities" className="label">
              Cavities <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="cavities"
              name="cavities"
              type="number"
              min="1"
              step="1"
              value={cavities}
              onChange={(event) => onShotFieldChange(shotWeight, event.target.value)}
              placeholder="e.g. 4"
              className="field mt-1.5"
              aria-label="Shot cavities"
            />
            <p className="mt-1 text-xs text-slate-500">
              {shotMode && selectedVariant && weightKg > 0
                ? `${formatNumber(moulds)} × ${formatNumber(selectedVariant.weightG)} g = ${formatNumber(moulds * selectedVariant.weightG)} g finished · ${formatNumber(Math.max(Number(shotWeight) - moulds * selectedVariant.weightG, 0))} g runner scrap per shot`
                : "Finished pieces cut from one shot. Enter both shot fields for shot mode, or leave both blank for the piece-weight formula."}
            </p>
          </div>

          <div>
            <label htmlFor="wastagePct" className="label">
              {shotMode ? "Extra rejects %" : "Wastage %"}
            </label>
            <input
              id="wastagePct"
              name="wastagePct"
              type="number"
              min="0"
              max="99.99"
              step="0.01"
              value={wastage}
              onChange={(event) => {
                setWastageTouched(true);
                setWastage(event.target.value);
              }}
              className="field mt-1.5"
            />
            <p className="mt-1 text-xs text-slate-500">
              {shotMode
                ? "Extra rejected pieces only. Runner scrap is counted separately. Use 0 for none."
                : `Default is ${formatNumber(defaultWastagePct)}%. Change it for this run if needed.`}
            </p>
          </div>
        </div>
      </section>

      <section className="card border-emerald-200 bg-emerald-50/50 p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
              Calculated output
            </p>
            <p className="mt-1 text-3xl font-semibold tracking-tight text-slate-900">
              {formatNumber(calculatedPieces)}{" "}
              <span className="text-base font-medium text-slate-500">pieces</span>
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {outcome.mode === "shot" && outcome.valid
                ? `${formatNumber(outcome.shots)} complete shots × ${formatNumber(moulds)} cavities, less ${formatNumber(wastageNumber)}% rejects`
                : weightKg > 0 && selectedVariant
                  ? `${formatNumber(weightKg)} kg ÷ ${formatNumber(selectedVariant.weightG)} g per piece, less ${formatNumber(wastageNumber)}% wastage`
                  : "Enter a material weight to see the live calculation."}
            </p>
          </div>

          <div className="w-full sm:max-w-xs">
            <label htmlFor="actualPieces" className="label">
              Actual pieces <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="actualPieces"
              name="actualPieces"
              type="number"
              min={1}
              step={1}
              value={actualPieces}
              onChange={(event) => setActualPieces(event.target.value)}
              placeholder={calculatedPieces > 0 ? `Calculated: ${calculatedPieces}` : "Enter pieces"}
              className="field mt-1.5"
            />
            <p className="mt-1 text-xs text-slate-600">
              Leave blank to use the calculated count. Correct it if the real output was different.
            </p>
          </div>
        </div>

        {outcome.mode === "shot" && outcome.valid && (
          <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-lg bg-white/70 px-4 py-3 ring-1 ring-emerald-100">
              <dt className="text-xs font-medium text-slate-500">Complete shots</dt>
              <dd className="mt-1 text-lg font-semibold text-slate-900">
                {formatNumber(outcome.shots)}
              </dd>
            </div>
            <div className="rounded-lg bg-white/70 px-4 py-3 ring-1 ring-emerald-100">
              <dt className="text-xs font-medium text-slate-500">Runner scrap per shot</dt>
              <dd className="mt-1 text-lg font-semibold text-slate-900">
                {preciseNumber.format(outcome.runnerScrapPerShotG)} g
              </dd>
            </div>
            <div className="rounded-lg bg-white/70 px-4 py-3 ring-1 ring-emerald-100">
              <dt className="text-xs font-medium text-slate-500">Total wastage</dt>
              <dd className="mt-1 text-lg font-semibold text-slate-900">
                {formatWeightKg(outcome.calculatedWastageKg)}
              </dd>
            </div>
            <div className="rounded-lg bg-white/70 px-4 py-3 ring-1 ring-emerald-100">
              <dt className="text-xs font-medium text-slate-500">Leftover material</dt>
              <dd className="mt-1 text-lg font-semibold text-slate-900">
                {formatWeightKg(outcome.leftoverMaterialKg)}
              </dd>
            </div>
            <div className="rounded-lg bg-white/70 px-4 py-3 ring-1 ring-emerald-100">
              <dt className="text-xs font-medium text-slate-500">Finished weight</dt>
              <dd className="mt-1 text-lg font-semibold text-slate-900">
                {formatWeightKg(
                  (calculatedPieces * (selectedVariant?.weightG ?? 0)) / 1000,
                )}
              </dd>
            </div>
            <div className="rounded-lg bg-white/70 px-4 py-3 ring-1 ring-emerald-100">
              <dt className="text-xs font-medium text-slate-500">Rejected pieces</dt>
              <dd className="mt-1 text-lg font-semibold text-slate-900">
                {formatNumber(
                  outcome.mode === "shot"
                    ? outcome.shots * moulds - outcome.calculatedPieces
                    : 0,
                )}
              </dd>
            </div>
          </dl>
        )}

        {partialShotInputs && (
          <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
            Enter both the sheet / shot weight and cavities to use shot mode, or leave both blank
            to use the piece-weight formula.
          </p>
        )}
        {outcome.finishedExceedsShot && (
          <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            Finished pieces weigh {formatNumber(moulds * (selectedVariant?.weightG ?? 0))} g per
            shot, more than the {formatNumber(Number(shotWeight))} g sheet. Check the cavities or
            the piece weight.
          </p>
        )}
        {calculatedPieces === 0 &&
          weightKg > 0 &&
          !partialShotInputs &&
          !outcome.finishedExceedsShot && (
            <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
              {shotMode
                ? "This run produces 0 pieces. Increase the material weight or reduce the extra rejects."
                : "This weight produces 0 pieces with the current wastage. Increase the weight, lower wastage, or enter the actual pieces."}
            </p>
          )}
        {overStock && (
          <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            The weight entered is more than the material available. Reduce it or record a new
            material receipt.
          </p>
        )}
      </section>

      <section className="card p-6">
        <label htmlFor="notes" className="label">
          Notes <span className="font-normal text-slate-400">(optional)</span>
        </label>
        <textarea
          id="notes"
          name="notes"
          rows={3}
          maxLength={1000}
          defaultValue={initial?.notes ?? ""}
          placeholder="Machine, shift, operator, quality notes…"
          className="field mt-1.5"
        />
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn-primary">
          {mode === "edit" ? "Save changes" : "Save production"}
        </button>
        <a href="/production" className="btn-secondary">
          Cancel
        </a>
        <p className="text-xs text-slate-500">
          Saving deducts material and adds finished pieces immediately.
        </p>
      </div>
    </form>
  );
}
