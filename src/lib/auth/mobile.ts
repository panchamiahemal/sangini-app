/**
 * Reusable Indian mobile-number normalisation & validation helper (Stage 3.3).
 *
 * Important product rule:
 * - Normalising & validating a mobile number only checks format for global uniqueness.
 * - It does NOT verify SIM/number ownership (OTP verification is deferred to a future stage).
 */

const GUJARATI_DIGITS = "૦૧૨૩૪૫૬૭૮૯";
const DEVANAGARI_DIGITS = "०१२३४५६७८९";
const INDIAN_E164_REGEX = /^[+]91[6-9][0-9]{9}$/;

export type MobileNormalizeResult =
  | { ok: true; normalized: string }
  | { ok: false; error: "invalid_mobile" };

/** Convert Gujarati and Devanagari numerals to ASCII digits. */
function toAsciiDigits(input: string): string {
  return input
    .replace(/[૦-૯]/g, (d) => String(GUJARATI_DIGITS.indexOf(d)))
    .replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));
}

/**
 * Normalise valid Indian mobile inputs into exact E.164 format `+91XXXXXXXXXX`.
 *
 * Accepted formats:
 *  - `9876543210`
 *  - `09876543210`
 *  - `919876543210`
 *  - `+919876543210`
 *  - Any of the above with harmless spaces, hyphens, parentheses, or dots
 *  - Gujarati / Devanagari numerals
 *
 * Strictly rejects invalid lengths, letters, malformed country codes (`++91`, `0091`, `+1`),
 * and Indian numbers whose first subscriber digit is not in `6..9`.
 */
export function normalizeIndianMobile(rawInput: unknown): MobileNormalizeResult {
  if (typeof rawInput !== "string") {
    return { ok: false, error: "invalid_mobile" };
  }

  // Reject control characters (including CR/LF/NUL/tabs) before trimming
  if (/[\u0000-\u001F\u007F]/.test(rawInput)) {
    return { ok: false, error: "invalid_mobile" };
  }

  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 32) {
    return { ok: false, error: "invalid_mobile" };
  }

  const ascii = toAsciiDigits(trimmed);
  // Strip only harmless formatting separators (spaces, hyphens, parentheses, dots)
  const compact = ascii.replace(/[\s\-().]+/g, "");

  // Reject any unexpected characters (only digits or a single leading `+` allowed)
  if (!/^\+?\d+$/.test(compact)) {
    return { ok: false, error: "invalid_mobile" };
  }

  let tenDigits = "";
  if (/^[6-9]\d{9}$/.test(compact)) {
    tenDigits = compact;
  } else if (/^0[6-9]\d{9}$/.test(compact)) {
    tenDigits = compact.slice(1);
  } else if (/^91[6-9]\d{9}$/.test(compact)) {
    tenDigits = compact.slice(2);
  } else if (/^\+91[6-9]\d{9}$/.test(compact)) {
    tenDigits = compact.slice(3);
  } else {
    return { ok: false, error: "invalid_mobile" };
  }

  const normalized = `+91${tenDigits}`;
  if (normalized.length !== 13 || !INDIAN_E164_REGEX.test(normalized)) {
    return { ok: false, error: "invalid_mobile" };
  }

  return { ok: true, normalized };
}

export function isValidIndianE164Mobile(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length === 13 &&
    INDIAN_E164_REGEX.test(value)
  );
}
