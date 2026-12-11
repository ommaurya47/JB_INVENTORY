"use client";

import { useRef, useState } from "react";
import { saveProductAction } from "@/app/(app)/products/actions";
import { formatNumber, piecesPerKg } from "@/lib/format";

type VariantRow = {
  key: number;
  micron: string;
  weightG: string;
  salePrice: string;
  wholesalePrice: string;
};

export type ProductFormValues = {
  id: number;
  name: string;
  sku: string | null;
  category: string | null;
  notes: string | null;
  lowStockPcs: number;
  active: boolean;
  variants: {
    micron: number;
    weightG: number;
    salePrice: number | null;
    wholesalePrice: number | null;
  }[];
};

type Props = {
  mode: "create" | "edit";
  categories: string[];
  initial?: ProductFormValues;
};

function toRows(initial?: ProductFormValues): VariantRow[] {
  if (!initial || initial.variants.length === 0) {
    return [{ key: 1, micron: "", weightG: "", salePrice: "", wholesalePrice: "" }];
  }

  return initial.variants.map((variant, index) => ({
    key: index + 1,
    micron: String(variant.micron),
    weightG: String(variant.weightG),
    salePrice: variant.salePrice !== null ? String(variant.salePrice) : "",
    wholesalePrice: variant.wholesalePrice !== null ? String(variant.wholesalePrice) : "",
  }));
}

export function ProductForm({ mode, categories, initial }: Props) {
  const nextKey = useRef(0);
  const [rows, setRows] = useState<VariantRow[]>(() => {
    const initialRows = toRows(initial);
    nextKey.current = initialRows.length + 1;
    return initialRows;
  });

  function addRow() {
    const key = nextKey.current;
    nextKey.current += 1;
    setRows((current) => [
      ...current,
      { key, micron: "", weightG: "", salePrice: "", wholesalePrice: "" },
    ]);
  }

  function removeRow(key: number) {
    setRows((current) => (current.length <= 1 ? current : current.filter((row) => row.key !== key)));
  }

  function updateRow(key: number, field: keyof Omit<VariantRow, "key">, value: string) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, [field]: value } : row)),
    );
  }

  return (
    <form action={saveProductAction} className="space-y-6">
      {mode === "edit" && initial && <input type="hidden" name="id" value={initial.id} />}

      <section className="card p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Product details</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Only the name is required. SKU and category help you find products later.
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              name="active"
              value="true"
              defaultChecked={initial?.active ?? true}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            Active
          </label>
        </div>

        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div className="md:col-span-2">
            <label htmlFor="name" className="label">
              Product name
            </label>
            <input
              id="name"
              name="name"
              type="text"
              required
              maxLength={120}
              defaultValue={initial?.name ?? ""}
              placeholder="e.g. Clear PET lid 500 ml"
              className="field mt-1.5"
            />
          </div>

          <div>
            <label htmlFor="sku" className="label">
              SKU <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="sku"
              name="sku"
              type="text"
              maxLength={60}
              defaultValue={initial?.sku ?? ""}
              placeholder="e.g. LID-500-CLR"
              className="field mt-1.5"
            />
            <p className="mt-1 text-xs text-slate-500">Must be unique if you use one.</p>
          </div>

          <div>
            <label htmlFor="category" className="label">
              Category <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="category"
              name="category"
              type="text"
              maxLength={60}
              list="product-categories"
              defaultValue={initial?.category ?? ""}
              placeholder="e.g. Lids"
              className="field mt-1.5"
            />
            <datalist id="product-categories">
              {categories.map((category) => (
                <option key={category} value={category} />
              ))}
            </datalist>
          </div>

          <div>
            <label htmlFor="lowStockPcs" className="label">
              Low stock alert <span className="font-normal text-slate-400">(pieces)</span>
            </label>
            <input
              id="lowStockPcs"
              name="lowStockPcs"
              type="number"
              min={0}
              step={1}
              defaultValue={initial?.lowStockPcs ?? 0}
              className="field mt-1.5"
            />
            <p className="mt-1 text-xs text-slate-500">
              Used on the dashboard once production starts.
            </p>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="notes" className="label">
              Notes <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              id="notes"
              name="notes"
              rows={2}
              maxLength={1000}
              defaultValue={initial?.notes ?? ""}
              placeholder="Colour, finish, packing notes…"
              className="field mt-1.5"
            />
          </div>
        </div>
      </section>

      <section className="card p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Micron sizes</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Add each thickness you make. The piece weight is how much one piece weighs in grams.
            </p>
          </div>
          <button type="button" onClick={addRow} className="btn-secondary shrink-0">
            + Add micron
          </button>
        </div>

        <div className="mt-5 space-y-3">
          <div className="hidden gap-3 px-1 text-xs font-semibold uppercase tracking-wide text-slate-500 md:grid md:grid-cols-[0.8fr_1fr_1fr_1fr_auto]">
            <span>Micron</span>
            <span>Piece weight (g)</span>
            <span>Sale price (₹)</span>
            <span>Wholesale price (₹)</span>
            <span className="w-9" />
          </div>

          {rows.map((row, index) => {
            const weight = Number(row.weightG);
            const perKg = piecesPerKg(weight);

            return (
              <div
                key={row.key}
                className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 md:grid-cols-[0.8fr_1fr_1fr_1fr_auto] md:items-start md:bg-transparent md:p-1"
              >
                <div>
                  <label className="label md:hidden" htmlFor={`micron-${row.key}`}>
                    Micron
                  </label>
                  <input
                    id={`micron-${row.key}`}
                    name="micron"
                    type="number"
                    required
                    min={1}
                    max={10000}
                    step={1}
                    value={row.micron}
                    onChange={(event) => updateRow(row.key, "micron", event.target.value)}
                    placeholder="300"
                    className="field"
                  />
                  <p className="mt-1 text-xs text-slate-400">Row {index + 1}</p>
                </div>

                <div>
                  <label className="label md:hidden" htmlFor={`weight-${row.key}`}>
                    Piece weight (g)
                  </label>
                  <input
                    id={`weight-${row.key}`}
                    name="weightG"
                    type="number"
                    required
                    min="0.001"
                    step="0.001"
                    value={row.weightG}
                    onChange={(event) => updateRow(row.key, "weightG", event.target.value)}
                    placeholder="e.g. 12.5"
                    className="field"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    {perKg > 0
                      ? `≈ ${formatNumber(perKg)} pcs per kg`
                      : "Grams per piece"}
                  </p>
                </div>

                <div>
                  <label className="label md:hidden" htmlFor={`sale-${row.key}`}>
                    Sale price (₹)
                  </label>
                  <input
                    id={`sale-${row.key}`}
                    name="salePrice"
                    type="number"
                    min="0"
                    step="0.01"
                    value={row.salePrice}
                    onChange={(event) => updateRow(row.key, "salePrice", event.target.value)}
                    placeholder="Optional"
                    className="field"
                  />
                </div>

                <div>
                  <label className="label md:hidden" htmlFor={`wholesale-${row.key}`}>
                    Wholesale price (₹)
                  </label>
                  <input
                    id={`wholesale-${row.key}`}
                    name="wholesalePrice"
                    type="number"
                    min="0"
                    step="0.01"
                    value={row.wholesalePrice}
                    onChange={(event) => updateRow(row.key, "wholesalePrice", event.target.value)}
                    placeholder="Optional"
                    className="field"
                  />
                </div>

                <div className="flex justify-end md:pt-1">
                  <button
                    type="button"
                    onClick={() => removeRow(row.key)}
                    disabled={rows.length <= 1}
                    aria-label={`Remove row ${index + 1}`}
                    className="rounded-lg px-2 py-2 text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-5 w-5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.8}
                      strokeLinecap="round"
                      aria-hidden
                    >
                      <path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13M10 11v5M14 11v5" />
                    </svg>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-4 text-xs text-slate-500">
          Prices are optional and per piece. You can update them at any time — past production and
          dispatches keep their own snapshot.
        </p>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn-primary">
          {mode === "edit" ? "Save changes" : "Save product"}
        </button>
        <a href="/products" className="btn-secondary">
          Cancel
        </a>
        <p className="text-xs text-slate-500">
          {mode === "edit"
            ? "Micron rows are saved exactly as shown."
            : "You can add more microns later."}
        </p>
      </div>
    </form>
  );
}
