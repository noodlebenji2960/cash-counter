/** Pure totals for a safe: coins in rolls, loose coins and notes, and free-form other items. */

import { fromCents, sanitizeQtyInput, toCents } from "./calculations";
import type { Denomination } from "./currency";
import type { OtherEntry, SafeInput, SafeInputs } from "./types";

const count = (digits: string | undefined): number => parseInt(digits || "0", 10) || 0;

/** Pieces of one denomination: full rolls plus loose ones. Notes have no rolls. */
export function safePieces(d: Denomination, input: SafeInput | undefined): number {
  const rolls = typeof d.rollSizes === "number" ? count(input?.rolls) * d.rollSizes : 0;
  return rolls + count(input?.loose);
}

export function safeDenominationTotal(d: Denomination, input: SafeInput | undefined): number {
  return fromCents(safePieces(d, input) * toCents(d.value));
}

/** An "other item" counts once it has a name or a value; the blank row at the end does not. */
export const isFilledOther = (entry: OtherEntry): boolean =>
  entry.name.trim() !== "" || entry.value.trim() !== "";

export type SafeTotals = {
  denominationsTotal: number;
  looseCoinsTotal: number;
  looseBillsTotal: number;
  othersTotal: number;
  grandTotal: number;
};

export function computeSafeTotals(
  inputs: SafeInputs | undefined,
  others: OtherEntry[] | undefined,
  denoms: Denomination[],
): SafeTotals {
  let denominationsCents = 0;
  let looseCoinsCents = 0;
  let looseBillsCents = 0;

  for (const d of denoms) {
    const input = inputs?.[d.value];
    const cents = toCents(d.value);
    denominationsCents += safePieces(d, input) * cents;

    const looseCents = count(input?.loose) * cents;
    if (typeof d.rollSizes === "number") looseCoinsCents += looseCents;
    else looseBillsCents += looseCents;
  }

  const othersCents = (others ?? []).reduce((sum, entry) => {
    const value = parseFloat(entry.value);
    return sum + (Number.isFinite(value) ? toCents(value) : 0);
  }, 0);

  return {
    denominationsTotal: fromCents(denominationsCents),
    looseCoinsTotal: fromCents(looseCoinsCents),
    looseBillsTotal: fromCents(looseBillsCents),
    othersTotal: fromCents(othersCents),
    grandTotal: fromCents(denominationsCents + othersCents),
  };
}

/** Rolls and loose counts are whole numbers. */
export const sanitizeCount = sanitizeQtyInput;
