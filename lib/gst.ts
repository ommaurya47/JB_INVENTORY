/**
 * Indian GSTIN helpers for supplier records.
 *
 * A GSTIN is 15 characters:
 *   2 digits state code, 5 letters PAN, 4 digits, 1 letter, 1 alphanumeric,
 *   the letter Z, then 1 checksum character.
 * Example: 27AAPFU0939F1ZV
 */

const GST_NO_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** Removes spaces and uppercases a GST number; blank becomes null. */
export function normaliseGstNo(value: string | null | undefined): string | null {
  if (!value) return null;
  const cleaned = value.replace(/\s+/g, "").toUpperCase();
  return cleaned.length > 0 ? cleaned : null;
}

/** True when the value is a well-formed 15-character GSTIN. */
export function isValidGstNo(value: string | null | undefined): boolean {
  const cleaned = normaliseGstNo(value);
  return cleaned !== null && GST_NO_REGEX.test(cleaned);
}

/** Formats a GSTIN for display, e.g. 27AAPFU0939F1ZV. */
export function formatGstNo(value: string | null | undefined): string | null {
  return normaliseGstNo(value);
}

export const GST_NO_EXAMPLE = "27AAPFU0939F1ZV";
export const GST_NO_HINT = `15 characters, e.g. ${GST_NO_EXAMPLE}`;
