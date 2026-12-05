/** History of counts: what is kept, and the numbers the history chart draws. */

import type { CashupStates, HistoryEntry } from "./types";

export const MAX_HISTORICAL_ENTRIES = 100;
export const MAX_HISTORICAL_AGE = 365 * 24 * 60 * 60 * 1000; // 1 year

/**
 * Changes less than this long after the previous one belong to the same count,
 * so they update its history point instead of adding one per keystroke.
 */
export const SESSION_GAP = 15 * 60 * 1000;

// ── Retention ─────────────────────────────────────────────────────────────────

/** Add an entry, dropping those older than a year and keeping only the newest 100. */
export function applyRetentionPolicy<T extends { timestamp: number }>(
  existing: T[],
  newEntry: T,
  now: number,
): T[] {
  const filtered = existing.filter((entry) => now - entry.timestamp <= MAX_HISTORICAL_AGE);
  const updated = [...filtered, newEntry];
  return updated.length > MAX_HISTORICAL_ENTRIES
    ? updated.slice(updated.length - MAX_HISTORICAL_ENTRIES)
    : updated;
}

/** Record the state after a change: one history point per count, not per keystroke. */
export function recordSnapshot(
  history: HistoryEntry[],
  cashupStates: CashupStates,
  now: number,
): HistoryEntry[] {
  const last = history[history.length - 1];
  if (last && JSON.stringify(last.cashupStates) === JSON.stringify(cashupStates)) return history;

  const sameCount = last !== undefined && now - last.timestamp < SESSION_GAP;
  const earlier = sameCount ? history.slice(0, -1) : history;
  return applyRetentionPolicy(earlier, { timestamp: now, cashupStates }, now);
}

// ── Chart data ────────────────────────────────────────────────────────────────

export const toNumber = (val: unknown): number => {
  const num = parseFloat(String(val ?? "0").trim());
  return Number.isFinite(num) ? num : 0;
};

/** The part of a history entry the chart reads; loose so old or partial entries still plot. */
type TillTotals = {
  cashupStates: {
    tills?: Record<string, { inputs?: Record<string, { total?: string | number }> }>;
  };
};

/** One denomination's total across all tills, per history entry. */
export function getDataForDenomination(data: TillTotals[], denom: string): number[] {
  return data.map((entry) =>
    Object.values(entry.cashupStates.tills || {}).reduce(
      (sum, till) => sum + toNumber(till.inputs?.[denom]?.total),
      0,
    ),
  );
}

/** Everything in all tills, per history entry. */
export function getTotalData(data: TillTotals[]): number[] {
  return data.map((entry) =>
    Object.values(entry.cashupStates.tills || {}).reduce(
      (sum, till) =>
        sum + Object.values(till.inputs || {}).reduce((subSum, v) => subSum + toNumber(v.total), 0),
      0,
    ),
  );
}

/** Largest plotted value; 1 when there is nothing to plot, so the scale never divides by 0. */
export function calcMaxValue(datasets: { data: number[] }[]): number {
  const hasData = datasets.some((ds) => ds.data.length > 0);
  if (!hasData) return 1;
  const rawMax = Math.max(...datasets.flatMap((ds) => ds.data));
  return Number.isFinite(rawMax) && rawMax > 0 ? rawMax : 1;
}

/** What the chart can plot: everything, or one denomination (by its storage key). */
export type SeriesKey = "total" | (string & {});

export type HistoryPoint = { timestamp: number; value: number };

export function historySeries(history: HistoryEntry[], series: SeriesKey): HistoryPoint[] {
  const values =
    series === "total" ? getTotalData(history) : getDataForDenomination(history, series);
  return history.map((entry, i) => ({ timestamp: entry.timestamp, value: values[i] ?? 0 }));
}

/**
 * Round axis ticks from 0 up to at least `max`: steps of 1, 2, 2.5 or 5 times a power of ten.
 */
export function niceTicks(max: number, targetSteps = 4): number[] {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 1;
  const rough = safeMax / targetSteps;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= rough) ?? rough;

  const ticks: number[] = [];
  for (let i = 0; i * step < safeMax + step; i++) {
    // Rebuild each tick from integers so 3 × 0.1 does not print as 0.30000000000000004.
    ticks.push(Math.round(i * step * 1e6) / 1e6);
  }
  return ticks;
}
