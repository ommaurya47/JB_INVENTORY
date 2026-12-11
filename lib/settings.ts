import { z } from "zod";

/** Pure settings rules, kept separate so they can be unit tested. */

export const MAX_WASTAGE_PCT = 99.99;
export const DEFAULT_WASTAGE_PCT = 3;
export const MAX_COMPANY_ADDRESS = 300;
export const MAX_LOGO_URL = 500;

const optionalText = (max: number, message: string) =>
  z.preprocess(
    (value) => (value === null || value === undefined ? "" : value),
    z.string().trim().max(max, message),
  );

export const settingsSchema = z.object({
  companyName: z
    .string()
    .trim()
    .min(1, "Enter a company name.")
    .max(80, "That company name is too long."),
  companyAddress: optionalText(
    MAX_COMPANY_ADDRESS,
    "That company address is too long.",
  ),
  companyLogoUrl: optionalText(MAX_LOGO_URL, "That logo URL is too long.").refine(
    (value) => value === "" || /^https?:\/\/\S+$/i.test(value),
    "Enter a full http:// or https:// logo URL, or leave it empty.",
  ),
  defaultWastagePct: z.coerce
    .number()
    .min(0, "Wastage cannot be negative.")
    .max(MAX_WASTAGE_PCT, "Wastage must be below 100%."),
});

export type SettingsInput = z.infer<typeof settingsSchema>;

/** Keeps a stored value usable even if it was written by hand. */
export function clampWastagePct(value: number): number {
  if (!Number.isFinite(value) || value < 0) return DEFAULT_WASTAGE_PCT;
  return Math.min(value, MAX_WASTAGE_PCT);
}
