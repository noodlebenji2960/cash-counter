/** Counting a safe: coins in rolls, loose coins and notes, and other things worth money. */

import { denomKey, type Denomination } from "./currency";
import type { Cents } from "./money";

/** What was counted of one denomination in a safe. */
export interface SafeRow {
  rolls: number;
  loose: number;
}

/** The rows of one safe, filed under `denomKey`. A missing row is an empty one. */
export type SafeRows = Record<string, SafeRow>;

/** A free-form line in a safe (vouchers, foreign cash…). */
export interface OtherItem {
  id: string;
  name: string;
  cents: Cents;
}

export const EMPTY_SAFE_ROW: SafeRow = { rolls: 0, loose: 0 };

/** Pieces of one denomination: full rolls plus loose ones. Notes have no rolls. */
export function safePieces(d: Denomination, row: SafeRow | undefined): number {
  return (row?.rolls ?? 0) * (d.rollSize ?? 0) + (row?.loose ?? 0);
}

export const safeRowTotal = (d: Denomination, row: SafeRow | undefined): Cents =>
  safePieces(d, row) * d.cents;

/** An "other item" counts once it has a name or a value; the blank row at the end does not. */
export const isFilledOther = (item: OtherItem): boolean =>
  item.name.trim() !== "" || item.cents !== 0;

export interface SafeTotals {
  looseNotes: Cents;
  looseCoins: Cents;
  others: Cents;
  /** Everything: rolls, loose pieces and other items. */
  grandTotal: Cents;
}

export function safeTotals(
  rows: SafeRows | undefined,
  others: OtherItem[] | undefined,
  denoms: Denomination[],
): SafeTotals {
  const totals: SafeTotals = { looseNotes: 0, looseCoins: 0, others: 0, grandTotal: 0 };

  for (const d of denoms) {
    const row = rows?.[denomKey(d)];
    const loose = (row?.loose ?? 0) * d.cents;
    if (d.kind === "coin") totals.looseCoins += loose;
    else totals.looseNotes += loose;
    totals.grandTotal += safeRowTotal(d, row);
  }

  totals.others = (others ?? []).reduce((sum, item) => sum + item.cents, 0);
  totals.grandTotal += totals.others;
  return totals;
}
