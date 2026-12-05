/**
 * Counting a till. A row holds the number of pieces counted of one denomination, and every
 * amount is worked out from that number: the row's total, the till's total, the history.
 * A row can be filled in three ways (pieces, their total, or their weight), and all three
 * end up as a number of pieces.
 */

import { denomKey, type Denomination } from "./currency";
import {
  MAX_QTY,
  decimalOnly,
  moneyOnly,
  parseCents,
  parseQty,
  plainAmount,
  type Cents,
  type Pieces,
} from "./money";

export interface TillRow {
  /** Pieces counted. */
  qty: number;
  /**
   * A typed total that is not a whole number of pieces, kept as typed so the row can say so
   * until it is put right. Absent whenever the total is simply qty × value.
   */
  typedTotal?: string;
  /** The scale reading the pieces were worked out from, in grams, as typed. */
  typedWeight?: string;
}

/** The rows of one till, filed under `denomKey`. A missing row is an empty one. */
export type TillRows = Record<string, TillRow>;

/** A reading further than this from a whole number of pieces could be either neighbour. */
const WEIGHT_TOLERANCE = 0.25;

// ── Filling in a row ──────────────────────────────────────────────────────────

export const rowFromQty = (text: string): TillRow => ({ qty: parseQty(text) });

/** As many whole pieces as the typed total pays for. */
export function rowFromTotal(d: Denomination, text: string): TillRow {
  const typed = moneyOnly(text);
  const cents = parseCents(typed);
  const qty = Math.min(Math.floor(cents / d.cents), MAX_QTY);
  return cents === qty * d.cents ? { qty } : { qty, typedTotal: typed };
}

/**
 * The whole number of pieces nearest to a scale reading. Nearest, not rounded down: scales
 * round, and coins wear, so seven 20c coins (40.18 g) often read 40.1.
 */
export function rowFromWeight(d: Denomination, text: string): TillRow {
  const typed = decimalOnly(text);
  const grams = parseFloat(typed);
  if (!d.weight || !Number.isFinite(grams) || grams <= 0) return { qty: 0 };
  return { qty: Math.min(Math.round(grams / d.weight), MAX_QTY), typedWeight: typed };
}

// ── Showing a row ─────────────────────────────────────────────────────────────

export type RowProblem =
  /** The typed total is not a whole number of pieces. */
  | { kind: "totalNotMultiple" }
  /** The typed total is more pieces than a row can hold. */
  | { kind: "tooMany" }
  /** The typed weight sits between two numbers of pieces. */
  | { kind: "weightBetween"; low: number; high: number };

/**
 * What is wrong with a row as it was typed, if anything. A weight only counts while the
 * weight column is on screen: nobody can correct a figure they cannot see.
 */
export function rowProblem(
  d: Denomination,
  row: TillRow | undefined,
  showWeight: boolean,
): RowProblem | undefined {
  if (row?.typedTotal !== undefined) {
    return parseCents(row.typedTotal) % d.cents === 0
      ? { kind: "tooMany" }
      : { kind: "totalNotMultiple" };
  }
  if (showWeight && d.weight && row?.typedWeight !== undefined) {
    const pieces = parseFloat(row.typedWeight) / d.weight;
    if (Math.abs(pieces - Math.round(pieces)) > WEIGHT_TOLERANCE) {
      return { kind: "weightBetween", low: Math.floor(pieces), high: Math.floor(pieces) + 1 };
    }
  }
  return undefined;
}

/** Grams for `qty` pieces, without float noise such as 6.8999999999999995. */
const nominalWeight = (d: Denomination, qty: number): string =>
  String(Math.round(qty * d.weight * 100) / 100);

/**
 * What each field of a row shows while nobody is typing in it: plain decimals with a point,
 * and nothing at all for an empty row (quicker to read down the column than zeros).
 */
export function rowText(
  d: Denomination,
  row: TillRow | undefined,
): { qty: string; total: string; weight: string } {
  const qty = row?.qty ?? 0;
  return {
    qty: qty > 0 ? String(qty) : "",
    total: row?.typedTotal ?? (qty > 0 ? plainAmount(qty * d.cents) : ""),
    weight: row?.typedWeight ?? (qty > 0 && d.weight ? nominalWeight(d, qty) : ""),
  };
}

// ── Adding up ─────────────────────────────────────────────────────────────────

/** Pieces counted of each denomination. */
export function tillPieces(rows: TillRows | undefined, denoms: Denomination[]): Pieces {
  const pieces: Pieces = {};
  for (const d of denoms) pieces[denomKey(d)] = rows?.[denomKey(d)]?.qty ?? 0;
  return pieces;
}

export const piecesTotal = (pieces: Pieces, denoms: Denomination[]): Cents =>
  denoms.reduce((sum, d) => sum + (pieces[denomKey(d)] ?? 0) * d.cents, 0);

export const tillTotal = (rows: TillRows | undefined, denoms: Denomination[]): Cents =>
  piecesTotal(tillPieces(rows, denoms), denoms);
