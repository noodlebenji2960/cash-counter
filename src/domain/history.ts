/**
 * The history of counts: what is kept, and the numbers the history chart draws.
 *
 * Every till and every safe has its own line of points, and each point says how many pieces
 * of each denomination it held (and, for a safe, what its other items were worth). A point is
 * written when something is counted, never when it is cleared: clearing a till after counting
 * it must not wipe that count from the record.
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

/** What one till or safe held at one count. */
export interface CountPoint {
  timestamp: number;
  pieces: Pieces;
  /** A safe's other items; always 0 for a till. */
  others: Cents;
}

/** The points of each till, or of each safe, filed under its id. */
export type ItemHistory = Record<string, CountPoint[]>;

export interface History {
  tills: ItemHistory;
  safes: ItemHistory;
}

export const EMPTY_HISTORY: History = { tills: {}, safes: {} };

// ── Recording ─────────────────────────────────────────────────────────────────

/**
 * Add the state after a change: one point per count, not per keystroke. Returns the very
 * same list when nothing changed. Points older than a year are dropped, and only the
 * newest hundred are kept.
 */
export function recordPoint(points: CountPoint[], point: CountPoint): CountPoint[] {
  const last = points[points.length - 1];
  if (last && samePoint(last, point)) return points;

  const sameCount = last !== undefined && point.timestamp - last.timestamp < SESSION_GAP;
  const kept = (sameCount ? points.slice(0, -1) : points).filter(
    (earlier) => point.timestamp - earlier.timestamp <= MAX_AGE,
  );
  return [...kept, point].slice(-MAX_POINTS);
}

/** The same count: every denomination (a missing one is none of it) and the other items. */
export function samePoint(a: CountPoint, b: CountPoint): boolean {
  if (a.others !== b.others) return false;
  const keys = new Set([...Object.keys(a.pieces), ...Object.keys(b.pieces)]);
  return [...keys].every((key) => (a.pieces[key] ?? 0) === (b.pieces[key] ?? 0));
}

/** Whether a point holds anything at all. */
export const isEmptyPoint = (point: CountPoint): boolean =>
  point.others === 0 && Object.values(point.pieces).every((qty) => qty === 0);

// ── Chart data ────────────────────────────────────────────────────────────────

export interface ChartPoint {
  timestamp: number;
  value: Cents;
}

/** What one denomination of a point was worth. */
export const denominationValue = (point: CountPoint, d: Denomination): Cents =>
  (point.pieces[denomKey(d)] ?? 0) * d.cents;

/** What a point came to in all: every piece, and the other items. */
export const pointTotal = (point: CountPoint, denoms: Denomination[]): Cents =>
  denoms.reduce((sum, d) => sum + denominationValue(point, d), point.others);

/** A line of a till's or safe's totals, one value per count. */
export const totalLine = (points: CountPoint[], denoms: Denomination[]): ChartPoint[] =>
  points.map((point) => ({ timestamp: point.timestamp, value: pointTotal(point, denoms) }));

/** A line of what one denomination was worth, one value per count. */
export const denominationLine = (points: CountPoint[], d: Denomination): ChartPoint[] =>
  points.map((point) => ({ timestamp: point.timestamp, value: denominationValue(point, d) }));

/** A line of what a safe's other items were worth. */
export const othersLine = (points: CountPoint[]): ChartPoint[] =>
  points.map((point) => ({ timestamp: point.timestamp, value: point.others }));

/** The denominations a line of points ever held any of, highest first. */
export const denominationsCounted = (
  points: CountPoint[],
  denoms: Denomination[],
): Denomination[] =>
  denoms.filter((d) => points.some((point) => (point.pieces[denomKey(d)] ?? 0) > 0));

/** The value a line had at a moment: that of its last count at or before it, if any. */
export function valueAt(points: ChartPoint[], timestamp: number): Cents | undefined {
  let value: Cents | undefined;
  for (const point of points) {
    if (point.timestamp > timestamp) break;
    value = point.value;
  }
  return value;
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
