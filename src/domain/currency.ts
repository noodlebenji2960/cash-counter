/**
 * The currency this app counts. This one file is the only place that knows about euros:
 * labels and amounts everywhere else are formatted from `CURRENCY_CODE` by Intl, and the
 * pictures of notes and coins are drawn from `tone`.
 *
 * The table itself has to be written down: no API or library publishes coin weights and
 * bank roll sizes.
 */

export const CURRENCY_CODE = "EUR";

export type RollColor = "purple" | "yellow" | "green" | "orange" | "blue" | "pink" | "grey";

/** How DenominationGlyph draws the piece (colours live in DenominationGlyph.css). */
export type Tone =
  | "note-200"
  | "note-100"
  | "note-50"
  | "note-20"
  | "note-10"
  | "note-5"
  | "coin-silver-gold"
  | "coin-gold-silver"
  | "coin-gold"
  | "coin-copper";

export interface Denomination {
  /** Face value in whole currency units (0.5 = 50 cents). `String(value)` is the storage key. */
  value: number;
  kind: "note" | "coin";
  /** Weight of one piece in grams; 0 = cannot be counted by weight. */
  weight: number;
  /** Pieces in one bank roll; null = never rolled. */
  rollSizes: number | null;
  /** Colour of the roll's wrapper. */
  rollColor: RollColor | null;
  tone: Tone;
}

const note = (value: number, tone: Tone): Denomination => ({
  value,
  kind: "note",
  weight: 0,
  rollSizes: null,
  rollColor: null,
  tone,
});

const coin = (
  value: number,
  weight: number,
  rollSizes: number,
  rollColor: RollColor,
  tone: Tone,
): Denomination => ({ value, kind: "coin", weight, rollSizes, rollColor, tone });

/** Highest value first: the banking breakdown relies on this order. */
export const denominations: Denomination[] = [
  note(200, "note-200"),
  note(100, "note-100"),
  note(50, "note-50"),
  note(20, "note-20"),
  note(10, "note-10"),
  note(5, "note-5"),
  coin(2, 8.5, 25, "purple", "coin-silver-gold"),
  coin(1, 7.5, 25, "yellow", "coin-gold-silver"),
  coin(0.5, 7.8, 40, "green", "coin-gold"),
  coin(0.2, 5.74, 40, "orange", "coin-gold"),
  coin(0.1, 4.1, 40, "blue", "coin-gold"),
  coin(0.05, 3.92, 50, "pink", "coin-copper"),
  coin(0.02, 3.06, 50, "grey", "coin-copper"),
  coin(0.01, 2.3, 50, "grey", "coin-copper"),
];

export const denomKey = (d: Denomination): string => String(d.value);

export const findDenomination = (value: number): Denomination | undefined =>
  denominations.find((d) => d.value === value);
