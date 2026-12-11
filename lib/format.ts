const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const numberIN = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 2,
});

/** Formats a number as Indian rupees, e.g. 125000 -> ₹1,25,000 */
export function formatINR(value: number | string): string {
  const amount = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(amount)) return "₹0";
  return inr.format(amount);
}

/** Formats a plain number with Indian digit grouping. */
export function formatNumber(value: number | string): string {
  const amount = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(amount)) return "0";
  return numberIN.format(amount);
}

/** 1 ton = 1000 kg */
export function tonsToKg(tons: number): number {
  return tons * 1000;
}

/** 1 kg = 1000 g */
export function kgToGrams(kg: number): number {
  return kg * 1000;
}

/** How many pieces fit in one kilogram for a given piece weight in grams. */
export function piecesPerKg(weightG: number): number {
  if (!Number.isFinite(weightG) || weightG <= 0) return 0;
  return 1000 / weightG;
}

/** Human-friendly weight display. */
export function formatKg(kg: number): string {
  if (kg >= 1000) {
    const tons = kg / 1000;
    return `${formatNumber(tons)} t`;
  }
  return `${formatNumber(kg)} kg`;
}

/** Today's date in local time, as YYYY-MM-DD. */
export function todayISO(): string {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

/** Formats a date for display (e.g. 04 Nov 2026). */
export function formatDate(value: Date | string): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(year, month - 1, day)));
  }

  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** Date and time in India, used for "Generated at" on reports and exports. */
export function formatDateTimeIST(value: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(value);
}

/** Initials for avatars, e.g. "JB Admin" -> "JA" */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/** Two-letter logo mark from the company name, e.g. "JB Inventory" -> "JB". */
export function brandMark(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0] ?? "";

  if (words.length > 1 && first.length <= 2) {
    return `${first}${words[1][0] ?? ""}`.toUpperCase().slice(0, 2);
  }

  return (first.slice(0, 2) || "JB").toUpperCase();
}
