/**
 * The currency this app counts. This one file is the only place that knows about euros:
 * labels and amounts everywhere else are formatted from `CURRENCY_CODE` by Intl, and the
 * pictures of the notes and coins are named after their value in cents
 * (src/assets/denominations).
 *
 * The table itself has to be written down: no API or library publishes coin weights and
 * bank roll sizes.
 */

export const CURRENCY_CODE = "EUR";

export type RollColor = "purple" | "yellow" | "green" | "orange" | "blue" | "pink" | "grey";

export interface Denomination {
  /** Face value in cents: 50 for a 50c coin, 5000 for a €50 note. */
  cents: number;
  kind: "note" | "coin";
  /** Weight of one piece in grams; 0 = cannot be counted by weight. */
  weight: number;
  /** Pieces in one bank roll; null = never rolled. */
  rollSize: number | null;
  /** Colour of the roll's wrapper. */
  rollColor: RollColor | null;
}

const note = (cents: number): Denomination => ({
  cents,
  kind: "note",
  weight: 0,
  rollSize: null,
  rollColor: null,
});

const coin = (
  cents: number,
  weight: number,
  rollSize: number,
  rollColor: RollColor,
): Denomination => ({ cents, kind: "coin", weight, rollSize, rollColor });

/** Highest value first. */
export const denominations: Denomination[] = [
  note(20000),
  note(10000),
  note(5000),
  note(2000),
  note(1000),
  note(500),
  coin(200, 8.5, 25, "purple"),
  coin(100, 7.5, 25, "yellow"),
  coin(50, 7.8, 40, "green"),
  coin(20, 5.74, 40, "orange"),
  coin(10, 4.1, 40, "blue"),
  coin(5, 3.92, 50, "pink"),
  coin(2, 3.06, 50, "grey"),
  coin(1, 2.3, 50, "grey"),
];

/** What a denomination is filed under wherever counts are kept: its value in cents. */
export const denomKey = (d: Denomination): string => String(d.cents);
