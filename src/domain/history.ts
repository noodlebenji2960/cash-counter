/**
 * The history of counts: what is kept, and the numbers the history chart draws.
 *
 * Tills and safes each have their own line of points. A point is written when a count
 * changes, never when something is cleared or removed: clearing a till after counting it
 * must not wipe that count from the record.
 */

import { denomKey, type Denomination } from "./currency";
import type { Cents, Pieces } from "./money";

export const MAX_POINTS = 100;
export const MAX_AGE = 365 * 24 * 60 * 60 * 1000; // 1 year

/**
 * Changes less than this long after the previous one belong to the same count,
 * so they update its point instead of adding one per keystroke.
 */
export const SESSION_GAP = 15 * 60 * 1000;

/** A count of the tills: the pieces of each denomination in all of them together. */
export interface TillsPoint {
  timestamp: number;
  pieces: Pieces;
}

/** A count of the safes: what all of them held together. */
export interface SafesPoint {
  timestamp: number;
  cents: Cents;
}

export interface History {
  tills: TillsPoint[];
  safes: SafesPoint[];
}

export const EMPTY_HISTORY: History = { tills: [], safes: [] };

// ── Recording ─────────────────────────────────────────────────────────────────

/**
 * Add the state after a change: one point per count, not per keystroke. Returns the very
 * same list when nothing changed. Points older than a year are dropped, and only the
 * newest hundred are kept.
 */
export function recordPoint<T extends { timestamp: number }>(
  points: T[],
  point: T,
  same: (a: T, b: T) => boolean,
): T[] {
  const last = points[points.length - 1];
  if (last && same(last, point)) return points;

  const sameCount = last !== undefined && point.timestamp - last.timestamp < SESSION_GAP;
  const kept = (sameCount ? points.slice(0, -1) : points).filter(
    (earlier) => point.timestamp - earlier.timestamp <= MAX_AGE,
  );
  return [...kept, point].slice(-MAX_POINTS);
}

export function samePieces(a: TillsPoint, b: TillsPoint): boolean {
  const keys = new Set([...Object.keys(a.pieces), ...Object.keys(b.pieces)]);
  return [...keys].every((key) => (a.pieces[key] ?? 0) === (b.pieces[key] ?? 0));
}

export const sameCents = (a: SafesPoint, b: SafesPoint): boolean => a.cents === b.cents;

// ── Chart data ────────────────────────────────────────────────────────────────

/** What the chart can plot: all tills, all safes, or one denomination in the tills (its key). */
export type Series = "tills" | "safes" | (string & {});

export interface ChartPoint {
  timestamp: number;
  value: Cents;
}

export function historySeries(
  history: History,
  series: Series,
  denoms: Denomination[],
): ChartPoint[] {
  if (series === "safes") {
    return history.safes.map(({ timestamp, cents }) => ({ timestamp, value: cents }));
  }
  const plotted = series === "tills" ? denoms : denoms.filter((d) => denomKey(d) === series);
  return history.tills.map(({ timestamp, pieces }) => ({
    timestamp,
    value: plotted.reduce((sum, d) => sum + (pieces[denomKey(d)] ?? 0) * d.cents, 0),
  }));
}

/**
 * Round axis ticks from 0 up to at least `max`: steps of 1, 2, 2.5 or 5 times a power of ten,
 * and never a fraction (the chart counts in cents).
 */
export function niceTicks(max: number, targetSteps = 4): number[] {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 1;
  const rough = safeMax / targetSteps;
  const magnitude = Math.max(1, 10 ** Math.floor(Math.log10(rough)));
  const step =
    [1, 2, 2.5, 5, 10]
      .map((m) => m * magnitude)
      .find((candidate) => candidate >= rough && Number.isInteger(candidate)) ?? Math.ceil(rough);

  const ticks: number[] = [];
  for (let i = 0; i * step < safeMax + step; i++) ticks.push(i * step);
  return ticks;
}
