/**
 * Money is counted in whole cents, everywhere. Floats lose a coin now and then
 * (0.3 / 0.1 is 2.9999999999999996, so three 10c coins would count as two), and only
 * domain/format.ts ever turns cents into text for people.
 */

/** An amount of money in whole cents. */
export type Cents = number;

/** How many pieces of each denomination, filed under `denomKey`. Missing means none. */
export type Pieces = Record<string, number>;

/** More pieces than this in one row is a typing accident, and would overflow the layout. */
export const MAX_QTY = 999_999;

// ── What may be typed ─────────────────────────────────────────────────────────

/** Strip everything that is not a digit. */
export const digitsOnly = (input: string): string => input.replace(/[^0-9]/g, "");

/**
 * Keep digits and a single decimal point, with a leading 0 and at most `decimals` places.
 * A comma counts as the decimal point: it is the only one on many phone keypads.
 */
export function decimalOnly(input: string, decimals = Infinity): string {
  const [whole = "", ...rest] = input
    .replace(/,/g, ".")
    .replace(/[^0-9.]/g, "")
    .split(".");
  if (rest.length === 0) return whole;
  return `${whole || "0"}.${(rest[0] ?? "").slice(0, decimals)}`;
}

/** An amount of money as it may be typed: no more than two decimals. */
export const moneyOnly = (input: string): string => decimalOnly(input, 2);

// ── Reading what was typed ────────────────────────────────────────────────────

/** A typed whole number of pieces; 0 for anything else. */
export function parseQty(text: string): number {
  const qty = parseInt(digitsOnly(text), 10);
  return Number.isFinite(qty) && qty > 0 ? Math.min(qty, MAX_QTY) : 0;
}

/** A typed amount of money, in cents; 0 for anything that is not one. */
export function parseCents(text: string): Cents {
  const amount = parseFloat(moneyOnly(text));
  return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) : 0;
}

/** An amount as a field shows it: whole amounts without decimals ("100"), others in full ("75.50"). */
export const fieldAmount = (cents: Cents): string =>
  cents % 100 === 0 ? String(cents / 100) : plainAmount(cents);

/** Cents as a plain decimal for a field ("150.00"). Built from integers, so always exact. */
export const plainAmount = (cents: Cents): string =>
  `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
