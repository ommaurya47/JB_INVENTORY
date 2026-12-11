"use client";

import { useState } from "react";
import { saveDispatchAction } from "@/app/(app)/dispatch/actions";
import { roundCurrency } from "@/lib/dispatch-calc";
import { formatINR, formatNumber } from "@/lib/format";
import { GST_NO_EXAMPLE, GST_NO_HINT } from "@/lib/gst";
import {
  addDays,
  calculateGst,
  DEFAULT_REMINDER_INTERVAL_DAYS,
  DEFAULT_REMINDER_START_DAYS,
  MAX_REMINDER_DAYS,
  RECEIPT_DUE_DAYS,
} from "@/lib/receipts";

export type DispatchVariantOption = {
  micron: number;
  weightG: number;
  salePrice: number | null;
  wholesalePrice: number | null;
  availablePieces: number;
};

export type DispatchProductOption = {
  id: number;
  name: string;
  variants: DispatchVariantOption[];
};

export type DispatchFormValues = {
  id: number;
  dispatchDate: string;
  recipient: string;
  recipientGstNo: string | null;
  recipientAddress: string | null;
  boxCount: number | null;
  productId: number;
  micron: number;
  quantity: number;
  channel: "sale" | "wholesale";
  ratePerPiece: number | null;
  baseAmount: number | null;
  gstPct: number;
  dueDate: string | null;
  reminderStartDays: number;
  reminderIntervalDays: number;
  notes: string | null;
};

type Props = {
  mode: "create" | "edit";
  products: DispatchProductOption[];
  today: string;
  initial?: DispatchFormValues;
};

function firstVariant(product: DispatchProductOption | undefined) {
  return product?.variants[0];
}

function priceFor(
  variant: DispatchVariantOption | undefined,
  channel: "sale" | "wholesale",
): string {
  if (!variant) return "";
  const price = channel === "sale" ? variant.salePrice : variant.wholesalePrice;
  return price !== null ? String(price) : "";
}

function amountFromRate(rate: string, quantity: string): string {
  const rateNumber = Number(rate);
  const quantityNumber = Number(quantity);
  if (
    !Number.isFinite(rateNumber) ||
    rateNumber < 0 ||
    !Number.isFinite(quantityNumber) ||
    quantityNumber <= 0
  ) {
    return "";
  }
  return String(roundCurrency(rateNumber * quantityNumber));
}

export function DispatchForm({ mode, products, today, initial }: Props) {
  const initialProduct =
    products.find((product) => product.id === initial?.productId) ?? products[0];
  const initialVariant =
    initialProduct?.variants.find((variant) => variant.micron === initial?.micron) ??
    firstVariant(initialProduct);
  const initialChannel = initial?.channel ?? "sale";

  const [dispatchDate, setDispatchDate] = useState(initial?.dispatchDate ?? today);
  const [productId, setProductId] = useState(
    initial ? String(initial.productId) : initialProduct ? String(initialProduct.id) : "",
  );
  const [micron, setMicron] = useState(
    initial ? String(initial.micron) : initialVariant ? String(initialVariant.micron) : "",
  );
  const [channel, setChannel] = useState<"sale" | "wholesale">(initialChannel);
  const [quantity, setQuantity] = useState(initial ? String(initial.quantity) : "");
  const [rate, setRate] = useState(() => {
    if (initial) {
      return initial.ratePerPiece !== null ? String(initial.ratePerPiece) : "";
    }
    return priceFor(initialVariant, initialChannel);
  });
  const [base, setBase] = useState(() => {
    if (initial?.baseAmount !== null && initial?.baseAmount !== undefined) {
      return String(initial.baseAmount);
    }
    if (initial?.ratePerPiece !== null && initial?.ratePerPiece !== undefined) {
      return amountFromRate(String(initial.ratePerPiece), String(initial.quantity));
    }
    return "";
  });
  const [gstPct, setGstPct] = useState(initial ? String(initial.gstPct) : "18");
  const [dueDate, setDueDate] = useState(
    initial?.dueDate ?? addDays(initial?.dispatchDate ?? today, RECEIPT_DUE_DAYS),
  );
  const [reminderStart, setReminderStart] = useState(
    initial ? String(initial.reminderStartDays) : String(DEFAULT_REMINDER_START_DAYS),
  );
  const [reminderInterval, setReminderInterval] = useState(
    initial ? String(initial.reminderIntervalDays) : String(DEFAULT_REMINDER_INTERVAL_DAYS),
  );
  const [rateTouched, setRateTouched] = useState(
    Boolean(initial && initial.ratePerPiece !== null),
  );
  const [baseTouched, setBaseTouched] = useState(false);
  const [dueTouched, setDueTouched] = useState(Boolean(initial?.dueDate));

  const selectedProduct = products.find((product) => String(product.id) === productId);
  const selectedVariant = selectedProduct?.variants.find(
    (variant) => String(variant.micron) === micron,
  );

  const quantityNumber = Number(quantity);
  const quantityValue =
    Number.isFinite(quantityNumber) && quantityNumber > 0 ? quantityNumber : 0;
  const available = selectedVariant?.availablePieces ?? 0;
  const remaining = available - quantityValue;
  const overStock = quantityValue > 0 && quantityValue > available;
  const baseNumber = Number(base);
  const baseValue = Number.isFinite(baseNumber) && baseNumber >= 0 ? baseNumber : null;
  const gst = calculateGst(baseValue, Number(gstPct));
  const reminderStartNumber = Number(reminderStart);
  const reminderIntervalNumber = Number(reminderInterval);

  function applyPricing(
    variant: DispatchVariantOption | undefined,
    nextChannel: "sale" | "wholesale",
    nextQuantity: string,
  ) {
    if (!rateTouched) {
      const nextRate = priceFor(variant, nextChannel);
      setRate(nextRate);
      if (!baseTouched) setBase(amountFromRate(nextRate, nextQuantity));
    } else if (!baseTouched) {
      setBase(amountFromRate(rate, nextQuantity));
    }
  }

  function onProductChange(value: string) {
    setProductId(value);
    const product = products.find((item) => String(item.id) === value);
    const variant = firstVariant(product);
    setMicron(variant !== undefined ? String(variant.micron) : "");
    applyPricing(variant, channel, quantity);
  }

  function onMicronChange(value: string) {
    setMicron(value);
    const variant = selectedProduct?.variants.find(
      (item) => String(item.micron) === value,
    );
    applyPricing(variant, channel, quantity);
  }

  function onChannelChange(value: "sale" | "wholesale") {
    setChannel(value);
    if (!rateTouched) {
      const nextRate = priceFor(selectedVariant, value);
      setRate(nextRate);
      if (!baseTouched) setBase(amountFromRate(nextRate, quantity));
    }
  }

  function onQuantityChange(value: string) {
    setQuantity(value);
    if (!baseTouched) setBase(amountFromRate(rate, value));
  }

  function onRateChange(value: string) {
    setRate(value);
    setRateTouched(true);
    setBaseTouched(false);
    setBase(amountFromRate(value, quantity));
  }

  function onBaseChange(value: string) {
    setBase(value);
    setBaseTouched(true);
  }

  function onDispatchDateChange(value: string) {
    setDispatchDate(value);
    if (!dueTouched && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      setDueDate(addDays(value, RECEIPT_DUE_DAYS));
    }
  }

  return (
    <form action={saveDispatchAction} className="space-y-6">
      {mode === "edit" && initial && <input type="hidden" name="id" value={initial.id} />}

      <section className="card p-6">
        <h2 className="text-base font-semibold text-slate-900">What went out</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Choose the product and micron, then record who received it and how.
        </p>

        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div>
            <label htmlFor="dispatchDate" className="label">
              Dispatch date
            </label>
            <input
              id="dispatchDate"
              name="dispatchDate"
              type="date"
              required
              value={dispatchDate}
              onChange={(event) => onDispatchDateChange(event.target.value)}
              className="field mt-1.5"
            />
          </div>

          <div>
            <label htmlFor="recipient" className="label">
              Recipient
            </label>
            <input
              id="recipient"
              name="recipient"
              type="text"
              required
              maxLength={160}
              defaultValue={initial?.recipient ?? ""}
              placeholder="e.g. Sharma Pet Store"
              className="field mt-1.5"
            />
          </div>

          <div>
            <label htmlFor="recipientGstNo" className="label">
              Recipient GST No <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="recipientGstNo"
              name="recipientGstNo"
              type="text"
              maxLength={20}
              defaultValue={initial?.recipientGstNo ?? ""}
              placeholder={GST_NO_EXAMPLE}
              autoCapitalize="characters"
              spellCheck={false}
              className="field mt-1.5 font-mono uppercase"
            />
            <p className="mt-1 text-xs text-slate-500">{GST_NO_HINT}.</p>
          </div>

          <div>
            <label htmlFor="boxCount" className="label">
              Boxes <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="boxCount"
              name="boxCount"
              type="number"
              min={1}
              step={1}
              defaultValue={initial?.boxCount ?? ""}
              placeholder="e.g. 12"
              className="field mt-1.5"
            />
            <p className="mt-1 text-xs text-slate-500">
              Number of boxes or cartons this dispatch was packed in.
            </p>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="recipientAddress" className="label">
              Recipient address <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              id="recipientAddress"
              name="recipientAddress"
              rows={2}
              maxLength={500}
              defaultValue={initial?.recipientAddress ?? ""}
              placeholder="Shop / company, street, city, state, PIN"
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
              {products.length === 0 && <option value="">No finished stock available</option>}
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
              onChange={(event) => onMicronChange(event.target.value)}
              className="field mt-1.5"
            >
              {!selectedProduct && <option value="">Choose a product first</option>}
              {selectedProduct?.variants.map((variant) => (
                <option key={variant.micron} value={variant.micron}>
                  {variant.micron} µm · {formatNumber(variant.availablePieces)} pcs available
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="channel" className="label">
              Channel
            </label>
            <select
              id="channel"
              name="channel"
              required
              value={channel}
              onChange={(event) =>
                onChannelChange(event.target.value as "sale" | "wholesale")
              }
              className="field mt-1.5"
            >
              <option value="sale">Sale</option>
              <option value="wholesale">Wholesale</option>
            </select>
            <p className="mt-1 text-xs text-slate-500">
              The list price for this channel is used as the default rate.
            </p>
          </div>

          <div>
            <label htmlFor="quantity" className="label">
              Quantity (pieces)
            </label>
            <input
              id="quantity"
              name="quantity"
              type="number"
              required
              min={1}
              step={1}
              value={quantity}
              onChange={(event) => onQuantityChange(event.target.value)}
              placeholder="e.g. 500"
              className="field mt-1.5"
            />
            <p className={`mt-1 text-xs ${overStock ? "text-rose-600" : "text-slate-500"}`}>
              {selectedVariant
                ? overStock
                  ? `Only ${formatNumber(available)} pieces are available for this product and micron.`
                  : `${formatNumber(available)} pieces available before this dispatch.`
                : "Choose a product and micron."}
              {mode === "edit" ? " Already includes this dispatch's previous quantity." : ""}
            </p>
          </div>
        </div>
      </section>

      <section className="card border-sky-200 bg-sky-50/50 p-6">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-sky-700">
              Dispatch total
            </p>
            <p className="mt-1 text-3xl font-semibold tracking-tight text-slate-900">
              {formatNumber(quantityValue)}{" "}
              <span className="text-base font-medium text-slate-500">pieces</span>
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {selectedVariant
                ? `${selectedProduct?.name} · ${selectedVariant.micron} µm`
                : "Choose a product to see the dispatch details."}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-sky-700">
              Finished stock after
            </p>
            <p
              className={`mt-1 text-3xl font-semibold tracking-tight ${
                remaining < 0 ? "text-rose-600" : "text-slate-900"
              }`}
            >
              {formatNumber(Math.max(remaining, 0))}{" "}
              <span className="text-base font-medium text-slate-500">pieces</span>
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {formatNumber(available)} available now
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <div>
            <label htmlFor="ratePerPiece" className="label">
              Rate per piece <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="ratePerPiece"
              name="ratePerPiece"
              type="number"
              min="0"
              step="0.01"
              value={rate}
              onChange={(event) => onRateChange(event.target.value)}
              placeholder="e.g. 5.50"
              className="field mt-1.5"
            />
            <p className="mt-1 text-xs text-slate-600">
              {priceFor(selectedVariant, channel) !== ""
                ? `List ${channel} price: ${formatINR(Number(priceFor(selectedVariant, channel)))} per piece.`
                : "No list price is set for this product, micron and channel."}
            </p>
          </div>

          <div>
            <label htmlFor="baseAmount" className="label">
              Amount before GST{" "}
              <span className="font-normal text-slate-400">(₹, optional)</span>
            </label>
            <input
              id="baseAmount"
              name="baseAmount"
              type="number"
              min="0"
              step="0.01"
              value={base}
              onChange={(event) => onBaseChange(event.target.value)}
              placeholder="e.g. 2750"
              className="field mt-1.5"
            />
            <p className="mt-1 text-xs text-slate-600">
              {baseValue !== null
                ? `Before GST ${formatINR(baseValue)}.`
                : "Leave blank to calculate it from the rate and quantity."}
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
            <p className="mt-1 text-xs text-slate-500">Defaults to 18% and can be changed.</p>
          </div>
          <div>
            <p className="label">GST amount</p>
            <p className="mt-2 text-lg font-semibold text-slate-900">
              {formatINR(gst.gstAmount)}
            </p>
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
              min={dispatchDate}
              value={dueDate}
              onChange={(event) => {
                setDueDate(event.target.value);
                setDueTouched(true);
              }}
              className="field mt-1.5"
            />
            <p className="mt-1 text-xs text-slate-500">
              Defaults to {RECEIPT_DUE_DAYS} days after the dispatch date.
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
              Days after the dispatch date. Must be within {MAX_REMINDER_DAYS} days.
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
              1 = every day, 7 = weekly. Reminders continue until received in full.
            </p>
          </div>
        </div>

        {reminderStartNumber >= 0 && reminderIntervalNumber >= 1 && (
          <p className="mt-3 text-xs text-slate-600">
            Reminders start on{" "}
            {dispatchDate ? addDays(dispatchDate, reminderStartNumber) : "—"} and repeat every{" "}
            {reminderIntervalNumber} day{reminderIntervalNumber === 1 ? "" : "s"} until the amount
            is received in full.
          </p>
        )}

        <p className="mt-3 text-xs text-slate-600">
          {mode === "create"
            ? "Save the dispatch first, then record full or part-payments with a method and reference on the edit screen."
            : "Record full or part-payments with a method and reference in the Payments panel below."}
        </p>

        {overStock && (
          <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            The quantity entered is more than the finished stock available. Reduce it or record
            production first.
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
          placeholder="Order number, transport, payment notes…"
          className="field mt-1.5"
        />
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn-primary">
          {mode === "edit" ? "Save changes" : "Save dispatch"}
        </button>
        <a href="/dispatch" className="btn-secondary">
          Cancel
        </a>
        <p className="text-xs text-slate-500">
          Saving removes these pieces from finished stock immediately.
        </p>
      </div>
    </form>
  );
}
