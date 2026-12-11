/**
 * Money helpers for a dispatch.
 *
 * Rate is per piece and amount is the total bill. Either one can be entered:
 * the other is derived when it is blank. If both are provided they are kept as
 * entered (for example, a negotiated total that differs from rate × quantity).
 */
export type DispatchAmountInput = {
  quantity: number;
  ratePerPiece?: number | null;
  amount?: number | null;
};

export type DispatchAmounts = {
  ratePerPiece: number | null;
  amount: number | null;
};

export function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export function calculateDispatchAmounts({
  quantity,
  ratePerPiece,
  amount,
}: DispatchAmountInput): DispatchAmounts {
  const qty = Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
  const rate =
    typeof ratePerPiece === "number" && Number.isFinite(ratePerPiece) && ratePerPiece >= 0
      ? roundCurrency(ratePerPiece)
      : null;
  const total =
    typeof amount === "number" && Number.isFinite(amount) && amount >= 0
      ? roundCurrency(amount)
      : null;

  if (qty === 0) return { ratePerPiece: rate, amount: total };
  if (rate !== null && total === null) return { ratePerPiece: rate, amount: roundCurrency(rate * qty) };
  if (total !== null && rate === null) return { ratePerPiece: roundCurrency(total / qty), amount: total };

  return { ratePerPiece: rate, amount: total };
}
