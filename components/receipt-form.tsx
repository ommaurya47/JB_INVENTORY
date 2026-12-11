"use client";

import { useState } from "react";
import { saveReceiptAction } from "@/app/(app)/material-in/actions";
import { formatINR, formatNumber } from "@/lib/format";
import {
  addDays,
  calculateGst,
  DEFAULT_REMINDER_INTERVAL_DAYS,
  DEFAULT_REMINDER_START_DAYS,
  MAX_REMINDER_DAYS,
  RECEIPT_DUE_DAYS,
} from "@/lib/receipts";

type Option = { id: number; name: string };

export type ReceiptFormValues = {
  id: number;
  receiptDate: string;
  billNo: string;
  supplierId: number | null;
  materialTypeId: number;
  micron: number;
  enteredWeight: number;
  enteredUnit: "kg" | "ton";
  rollCount: number | null;
  ratePerKg: number | null;
  baseAmount: number | null;
  gstPct: number;
  dueDate: string | null;
  reminderStartDays: number;
  reminderIntervalDays: number;
  notes: string | null;
};

type Props = {
  mode: "create" | "edit";
  types: Option[];
  suppliers: Option[];
  today: string;
  defaultTypeId?: number;
  initial?: ReceiptFormValues;
};

const round2 = (value: number) => Math.round(value * 100) / 100;

export function ReceiptForm({ mode, types, suppliers, today, defaultTypeId, initial }: Props) {
  const initialBase = initial?.baseAmount ?? null;
  const initialDate = initial?.receiptDate ?? today;

  const [unit, setUnit] = useState<"kg" | "ton">(initial?.enteredUnit ?? "kg");
  const [weight, setWeight] = useState(
    initial?.enteredWeight !== undefined ? String(initial.enteredWeight) : "",
  );
  const [rate, setRate] = useState(
    initial?.ratePerKg !== null && initial?.ratePerKg !== undefined
      ? String(initial.ratePerKg)
      : "",
  );
  const [base, setBase] = useState(initialBase !== null ? String(initialBase) : "");
  const [gstPct, setGstPct] = useState(initial ? String(initial.gstPct) : "18");
  const [receiptDate, setReceiptDate] = useState(initialDate);
  const [dueDate, setDueDate] = useState(
    initial?.dueDate ?? addDays(initialDate, RECEIPT_DUE_DAYS),
  );
  const [dueTouched, setDueTouched] = useState(false);
  const [reminderStart, setReminderStart] = useState(
    initial ? String(initial.reminderStartDays) : String(DEFAULT_REMINDER_START_DAYS),
  );
  const [reminderInterval, setReminderInterval] = useState(
    initial ? String(initial.reminderIntervalDays) : String(DEFAULT_REMINDER_INTERVAL_DAYS),
  );

  const weightNumber = Number(weight);
  const weightKg =
    Number.isFinite(weightNumber) && weightNumber > 0
      ? unit === "ton"
        ? weightNumber * 1000
        : weightNumber
      : 0;

  function kgOf(value: string, nextUnit: "kg" | "ton"): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return nextUnit === "ton" ? parsed * 1000 : parsed;
  }

  function syncFromRate(nextRate: string, nextWeight: string, nextUnit: "kg" | "ton") {
    const kg = kgOf(nextWeight, nextUnit);
    if (kg <= 0) return;
    const parsed = Number(nextRate);
    if (Number.isFinite(parsed)) setBase(String(round2(parsed * kg)));
  }

  function onWeightChange(value: string) {
    setWeight(value);

    if (rate !== "") {
      syncFromRate(rate, value, unit);
    } else if (base !== "") {
      const kg = kgOf(value, unit);
      const parsed = Number(base);
      if (kg > 0 && Number.isFinite(parsed)) setRate(String(round2(parsed / kg)));
    }
  }

  function onUnitChange(value: "kg" | "ton") {
    setUnit(value);

    if (rate !== "") {
      syncFromRate(rate, weight, value);
    } else if (base !== "") {
      const kg = kgOf(weight, value);
      const parsed = Number(base);
      if (kg > 0 && Number.isFinite(parsed)) setRate(String(round2(parsed / kg)));
    }
  }

  function onRateChange(value: string) {
    setRate(value);

    if (value !== "") {
      syncFromRate(value, weight, unit);
    }
  }

  function onBaseChange(value: string) {
    setBase(value);

    if (value === "") {
      setRate("");
      return;
    }

    const parsed = Number(value);
    if (Number.isFinite(parsed) && weightKg > 0) {
      setRate(String(round2(parsed / weightKg)));
    }
  }

  function onReceiptDateChange(value: string) {
    setReceiptDate(value);
    if (!dueTouched && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      setDueDate(addDays(value, RECEIPT_DUE_DAYS));
    }
  }

  const baseNumber = base === "" ? null : Number(base);
  const gst = calculateGst(
    baseNumber !== null && Number.isFinite(baseNumber) ? baseNumber : null,
    Number(gstPct),
  );
  const selectedType = initial?.materialTypeId ?? defaultTypeId ?? types[0]?.id;
  const reminderStartNumber = Number(reminderStart);
  const reminderIntervalNumber = Number(reminderInterval);

  return (
    <form action={saveReceiptAction} className="card p-6">
      {mode === "edit" && initial && <input type="hidden" name="id" value={initial.id} />}

      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <label htmlFor="receiptDate" className="label">
            Receipt date
          </label>
          <input
            id="receiptDate"
            name="receiptDate"
            type="date"
            required
            value={receiptDate}
            onChange={(event) => onReceiptDateChange(event.target.value)}
            className="field mt-1.5"
          />
        </div>

        <div>
          <label htmlFor="billNo" className="label">
            Bill number
          </label>
          <input
            id="billNo"
            name="billNo"
            type="text"
            required
            maxLength={100}
            defaultValue={initial?.billNo ?? ""}
            placeholder="e.g. INV-2048"
            className="field mt-1.5"
          />
        </div>

        <div>
          <label htmlFor="materialTypeId" className="label">
            Material type
          </label>
          <select
            id="materialTypeId"
            name="materialTypeId"
            required
            defaultValue={selectedType ?? ""}
            className="field mt-1.5"
          >
            {types.length === 0 && <option value="">Add a material type first</option>}
            {types.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="micron" className="label">
            Micron
          </label>
          <input
            id="micron"
            name="micron"
            type="number"
            required
            min={1}
            max={10000}
            step={1}
            defaultValue={initial?.micron ?? ""}
            placeholder="e.g. 300"
            className="field mt-1.5"
          />
          <p className="mt-1 text-xs text-slate-500">Sheet thickness — a whole number.</p>
        </div>

        <div>
          <label htmlFor="weight" className="label">
            Weight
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
              onChange={(event) => onWeightChange(event.target.value)}
              placeholder="e.g. 100"
              className="field"
            />
            <select
              name="unit"
              aria-label="Weight unit"
              value={unit}
              onChange={(event) => onUnitChange(event.target.value as "kg" | "ton")}
              className="field w-28"
            >
              <option value="kg">kg</option>
              <option value="ton">ton</option>
            </select>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {weightKg > 0
              ? `Stored as ${formatNumber(weightKg)} kg`
              : "1 ton = 1,000 kg. Both are stored as kg."}
          </p>
        </div>

        <div>
          <label htmlFor="rollCount" className="label">
            Roll count <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="rollCount"
            name="rollCount"
            type="number"
            min={1}
            max={1000000}
            step={1}
            defaultValue={initial?.rollCount ?? ""}
            placeholder="e.g. 12"
            className="field mt-1.5"
          />
          <p className="mt-1 text-xs text-slate-500">How many rolls arrived in this bill.</p>
        </div>

        <div>
          <label htmlFor="supplierId" className="label">
            Supplier <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <select
            id="supplierId"
            name="supplierId"
            defaultValue={initial?.supplierId ?? ""}
            className="field mt-1.5"
          >
            <option value="">No supplier / not recorded</option>
            {suppliers.map((supplier) => (
              <option key={supplier.id} value={supplier.id}>
                {supplier.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="ratePerKg" className="label">
            Rate per kg <span className="font-normal text-slate-400">(₹, before GST)</span>
          </label>
          <input
            id="ratePerKg"
            name="ratePerKg"
            type="number"
            min="0"
            step="0.01"
            value={rate}
            onChange={(event) => onRateChange(event.target.value)}
            placeholder="e.g. 120"
            className="field mt-1.5"
          />
        </div>

        <div>
          <label htmlFor="baseAmount" className="label">
            Amount before GST <span className="font-normal text-slate-400">(₹)</span>
          </label>
          <input
            id="baseAmount"
            name="baseAmount"
            type="number"
            min="0"
            step="0.01"
            value={base}
            onChange={(event) => onBaseChange(event.target.value)}
            placeholder="e.g. 12000"
            className="field mt-1.5"
          />
          <p className="mt-1 text-xs text-slate-500">
            Fill rate or amount — the other is calculated.
            {weightKg > 0 && rate !== "" && Number(rate) > 0
              ? ` Rate × weight = ${formatINR(Number(rate) * weightKg)}.`
              : ""}
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-4 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 sm:grid-cols-3">
        <div>
          <label htmlFor="gstPct" className="label">
            GST %
          </label>
          <div className="mt-1.5 flex items-center gap-2">
            <input
              id="gstPct"
              name="gstPct"
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={gstPct}
              onChange={(event) => setGstPct(event.target.value)}
              className="field w-24"
            />
            <span className="text-sm text-slate-600">%</span>
          </div>
        </div>
        <div>
          <p className="label">GST amount</p>
          <p className="mt-2 text-lg font-semibold text-slate-900">{formatINR(gst.gstAmount)}</p>
        </div>
        <div>
          <p className="label">Total bill (incl. GST)</p>
          <p className="mt-2 text-lg font-semibold text-slate-900">
            {gst.totalAmount !== null ? formatINR(gst.totalAmount) : "—"}
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-3">
        <div>
          <label htmlFor="dueDate" className="label">
            Payment due date
          </label>
          <input
            id="dueDate"
            name="dueDate"
            type="date"
            min={receiptDate}
            value={dueDate}
            onChange={(event) => {
              setDueDate(event.target.value);
              setDueTouched(true);
            }}
            className="field mt-1.5"
          />
          <p className="mt-1 text-xs text-slate-500">
            Defaults to {RECEIPT_DUE_DAYS} days after the receipt date.
          </p>
        </div>

        <div>
          <label htmlFor="reminderStartDays" className="label">
            First reminder after
          </label>
          <div className="mt-1.5 flex items-center gap-2">
            <input
              id="reminderStartDays"
              name="reminderStartDays"
              type="number"
              min={0}
              max={MAX_REMINDER_DAYS}
              step={1}
              value={reminderStart}
              onChange={(event) => setReminderStart(event.target.value)}
              className="field w-24"
            />
            <span className="text-sm text-slate-600">days</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Days after the bill date. Must be within {MAX_REMINDER_DAYS} days.
          </p>
        </div>

        <div>
          <label htmlFor="reminderIntervalDays" className="label">
            Repeat every
          </label>
          <div className="mt-1.5 flex items-center gap-2">
            <input
              id="reminderIntervalDays"
              name="reminderIntervalDays"
              type="number"
              min={1}
              max={MAX_REMINDER_DAYS}
              step={1}
              value={reminderInterval}
              onChange={(event) => setReminderInterval(event.target.value)}
              className="field w-24"
            />
            <span className="text-sm text-slate-600">days</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            1 = every day, 7 = weekly. Reminders continue until the bill is paid.
          </p>
        </div>
      </div>

      {reminderStartNumber >= 0 && reminderIntervalNumber >= 1 && (
        <p className="mt-3 text-xs text-slate-500">
          Reminders start on {receiptDate ? addDays(receiptDate, reminderStartNumber) : "—"} and
          repeat every {reminderIntervalNumber} day{reminderIntervalNumber === 1 ? "" : "s"} until
          paid.
        </p>
      )}

      <div className="mt-5">
        <label htmlFor="notes" className="label">
          Notes <span className="font-normal text-slate-400">(optional)</span>
        </label>
        <textarea
          id="notes"
          name="notes"
          rows={3}
          maxLength={1000}
          defaultValue={initial?.notes ?? ""}
          placeholder="Roll count, quality notes, vehicle number…"
          className="field mt-1.5"
        />
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button type="submit" className="btn-primary">
          {mode === "edit" ? "Save changes" : "Save receipt"}
        </button>
        <a href="/material-in" className="btn-secondary">
          Cancel
        </a>
        <p className="text-xs text-slate-500">Stock and payment totals update immediately after saving.</p>
      </div>
    </form>
  );
}
