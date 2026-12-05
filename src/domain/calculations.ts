/**
 * Pure calculation functions for counting a till and splitting it into float and banking.
 *
 * Money is added up in whole cents. Floats lose a coin now and then
 * (0.3 / 0.1 is 2.9999999999999996, so three 10c coins would count as two).
 */

import type { Denomination } from "./currency";
import type { TillInput, TillInputs } from "./types";

/** More pieces than this in one row is a typing accident, and would overflow the layout. */
const MAX_QTY = 999_999;

export const toCents = (amount: number): number => Math.round(amount * 100);
export const fromCents = (cents: number): number => cents / 100;

// ── Input sanitisation ────────────────────────────────────────────────────────

/** Strip everything that is not a digit. */
export const sanitizeQtyInput = (input: string): string => input.replace(/[^0-9]/g, "");

/**
 * Keep digits and a single decimal point; add a leading 0.
 * A comma counts as the decimal point: it is the only one on many phone keypads.
 */
export const sanitizeTotalInput = (input: string): string => {
  const cleaned = input.replace(/,/g, ".").replace(/[^0-9.]/g, "");
  const parts = cleaned.split(".");
  const normalized = parts.length > 2 ? parts[0] + "." + parts[1] : cleaned;
  return normalized.startsWith(".") ? "0" + normalized : normalized;
};

const parseQty = (digits: string): number => {
  const qty = parseInt(digits, 10);
  return Number.isFinite(qty) && qty > 0 ? Math.min(qty, MAX_QTY) : 0;
};

/** Grams for `qty` pieces, without float noise such as 6.8999999999999995. */
const weightField = (qty: number, denom: Denomination | undefined): { weight?: string } =>
  denom?.weight ? { weight: String(Math.round(qty * denom.weight * 100) / 100) } : {};

// ── Per-denomination input helpers ───────────────────────────────────────────

export function calcFromQty(
  denomValue: number,
  qtyStr: string,
  denom: Denomination | undefined,
): TillInput {
  const qty = parseQty(sanitizeQtyInput(qtyStr));
  if (qty === 0) return { qty: "0", total: "0" };

  const total = fromCents(qty * toCents(denomValue)).toFixed(2);
  return { qty: String(qty), total, ...weightField(qty, denom) };
}

export function calcFromTotal(
  denomValue: number,
  totalStr: string,
  denom: Denomination | undefined,
): TillInput {
  const sanitized = sanitizeTotalInput(totalStr);
  const total = parseFloat(sanitized) || 0;
  if (total === 0) return { qty: "0", total: "0" };

  const qty = Math.min(Math.floor(toCents(total) / toCents(denomValue)), MAX_QTY);
  return { qty: String(qty), total: sanitized, ...weightField(qty, denom) };
}

export function calcFromWeight(
  denomValue: number,
  weightStr: string,
  denom: Denomination | undefined,
): TillInput & { weight: string } {
  const none = { qty: "0", total: "0", weight: "0" };
  if (!denom?.weight) return none;

  const sanitized = sanitizeTotalInput(weightStr);
  const weight = parseFloat(sanitized);
  // The tiny nudge keeps an exact multiple (3 × 5.74 g) from flooring to one coin fewer.
  const qty = Number.isFinite(weight)
    ? Math.min(Math.floor(weight / denom.weight + 1e-9), MAX_QTY)
    : 0;
  if (qty === 0) return none;

  return {
    qty: String(qty),
    total: fromCents(qty * toCents(denomValue)).toFixed(2),
    weight: sanitized,
  };
}

/**
 * Whether a till row makes sense: its total is at least one piece (or nothing at all), and a
 * typed weight is within half a gram of what that many pieces weigh.
 */
export function validateTillRow(
  d: Denomination,
  input: TillInput | undefined,
): { valid: boolean; weightValid: boolean } {
  const qty = parseQty(input?.qty ?? "0");
  const total = parseFloat(input?.total ?? "0") || 0;
  const weight = parseFloat(input?.weight ?? "");
  const weightValid = !d.weight || Number.isNaN(weight) || Math.abs(weight - qty * d.weight) < 0.5;
  return { valid: ((qty > 0 && total >= d.value) || total === 0) && weightValid, weightValid };
}

// ── Cash totals ───────────────────────────────────────────────────────────────

/** Pieces counted per denomination value, read from what was typed. */
export function quantitiesFromInputs(
  inputs: TillInputs | undefined,
  denoms: Denomination[],
): Record<number, number> {
  const quantities: Record<number, number> = {};
  for (const d of denoms) {
    quantities[d.value] = parseQty(inputs?.[d.value]?.qty ?? "0");
  }
  return quantities;
}

const totalCents = (inputQuantities: Record<number, number>, denoms: Denomination[]): number =>
  denoms.reduce((sum, d) => sum + (inputQuantities[d.value] || 0) * toCents(d.value), 0);

export function computeTotalCash(
  inputQuantities: Record<number, number>,
  denoms: Denomination[],
): number {
  return fromCents(totalCents(inputQuantities, denoms));
}

// ── Banking breakdown algorithm ───────────────────────────────────────────────

export type BreakdownResult = {
  bankBreakdown: Record<number, number>;
  floatBreakdown: Record<number, number>;
  floatTotal: number;
  bankTotal: number;
  isFloatExact: boolean;
};

/**
 * Greedy split: send as many of each denomination to the bank as fit (in the order given,
 * highest first) and leave the rest as the float.
 *
 * Whatever the bank still lacks at the end is less than every piece left in the float, so
 * no single piece can be moved to fix it: the float is then over target and `isFloatExact`
 * is false.
 */
export function computeBreakdown(
  inputQuantities: Record<number, number>,
  denoms: Denomination[],
  floatTarget: number,
): BreakdownResult {
  const floatTargetCents = Math.max(0, toCents(floatTarget) || 0);
  let remainingBank = Math.max(0, totalCents(inputQuantities, denoms) - floatTargetCents);

  const bankBreakdown: Record<number, number> = {};
  const floatBreakdown: Record<number, number> = {};
  let bankCents = 0;
  let floatCents = 0;

  for (const d of denoms) {
    const cents = toCents(d.value);
    const available = inputQuantities[d.value] || 0;
    const toBank = Math.min(available, Math.floor(remainingBank / cents));

    bankBreakdown[d.value] = toBank;
    floatBreakdown[d.value] = available - toBank;
    remainingBank -= toBank * cents;
    bankCents += toBank * cents;
    floatCents += (available - toBank) * cents;
  }

  return {
    bankBreakdown,
    floatBreakdown,
    floatTotal: fromCents(floatCents),
    bankTotal: fromCents(bankCents),
    isFloatExact: floatCents === floatTargetCents,
  };
}
