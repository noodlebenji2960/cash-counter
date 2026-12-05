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
  /** Face value in cents: 50 for a 50c coin, 5000 for a €50 note. */
  cents: number;
  kind: "note" | "coin";
  /** Weight of one piece in grams; 0 = cannot be counted by weight. */
  weight: number;
  /** Pieces in one bank roll; null = never rolled. */
  rollSize: number | null;
  /** Colour of the roll's wrapper. */
  rollColor: RollColor | null;
  tone: Tone;
}

const note = (cents: number, tone: Tone): Denomination => ({
  cents,
  kind: "note",
  weight: 0,
  rollSize: null,
  rollColor: null,
  tone,
});

const coin = (
  cents: number,
  weight: number,
  rollSize: number,
  rollColor: RollColor,
  tone: Tone,
): Denomination => ({ cents, kind: "coin", weight, rollSize, rollColor, tone });

/** Highest value first. */
export const denominations: Denomination[] = [
  note(20000, "note-200"),
  note(10000, "note-100"),
  note(5000, "note-50"),
  note(2000, "note-20"),
  note(1000, "note-10"),
  note(500, "note-5"),
  coin(200, 8.5, 25, "purple", "coin-silver-gold"),
  coin(100, 7.5, 25, "yellow", "coin-gold-silver"),
  coin(50, 7.8, 40, "green", "coin-gold"),
  coin(20, 5.74, 40, "orange", "coin-gold"),
  coin(10, 4.1, 40, "blue", "coin-gold"),
  coin(5, 3.92, 50, "pink", "coin-copper"),
  coin(2, 3.06, 50, "grey", "coin-copper"),
  coin(1, 2.3, 50, "grey", "coin-copper"),
];

/** What a denomination is filed under wherever counts are kept: its value in cents. */
export const denomKey = (d: Denomination): string => String(d.cents);
