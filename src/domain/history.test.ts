import { describe, expect, it } from "vitest";
import {
  MAX_HISTORICAL_AGE,
  SESSION_GAP,
  applyRetentionPolicy,
  calcMaxValue,
  getDataForDenomination,
  getTotalData,
  historySeries,
  niceTicks,
  recordSnapshot,
  toNumber,
} from "./history";
import type { CashupStates, HistoryEntry } from "./types";

// ── Chart data (from the app's chartData tests, now run against the real functions) ──

type TillInputs = Record<string, { total: string | number }>;
type Till = { inputs: TillInputs };
type Entry = { timestamp: number; cashupStates: { tills: Record<string, Till> } };

const makeEntry = (timestamp: number, tills: Record<string, Till>): Entry => ({
  timestamp,
  cashupStates: { tills },
});

describe("getDataForDenomination", () => {
  it("sums a single denomination across all tills for each entry", () => {
    const data = [
      makeEntry(1, { till1: { inputs: { "5": { total: "10" }, "10": { total: "20" } } } }),
      makeEntry(2, { till1: { inputs: { "5": { total: "15" } } } }),
    ];
    expect(getDataForDenomination(data, "5")).toEqual([10, 15]);
  });

  it("sums across multiple tills", () => {
    const data = [
      makeEntry(1, {
        till1: { inputs: { "5": { total: "10" } } },
        till2: { inputs: { "5": { total: "5" } } },
      }),
    ];
    expect(getDataForDenomination(data, "5")).toEqual([15]);
  });

  it("returns 0 when the denomination is missing from a till", () => {
    const data = [makeEntry(1, { till1: { inputs: { "10": { total: "20" } } } })];
    expect(getDataForDenomination(data, "5")).toEqual([0]);
  });

  it("returns 0 for each entry when data is empty", () => {
    expect(getDataForDenomination([], "5")).toEqual([]);
  });
});

describe("getTotalData", () => {
  it("sums all denominations across all tills per entry", () => {
    const data = [
      makeEntry(1, {
        till1: { inputs: { "5": { total: "10" }, "10": { total: "20" } } },
        till2: { inputs: { "5": { total: "5" } } },
      }),
    ];
    expect(getTotalData(data)).toEqual([35]);
  });

  it("handles multiple entries independently", () => {
    const data = [
      makeEntry(1, { till1: { inputs: { "5": { total: "10" } } } }),
      makeEntry(2, { till1: { inputs: { "5": { total: "20" } } } }),
    ];
    expect(getTotalData(data)).toEqual([10, 20]);
  });

  it("handles missing inputs gracefully", () => {
    const data = [makeEntry(1, { till1: { inputs: {} } })];
    expect(getTotalData(data)).toEqual([0]);
  });

  it("returns empty array for empty data", () => {
    expect(getTotalData([])).toEqual([]);
  });
});

describe("calcMaxValue", () => {
  it("returns the max value across all datasets", () => {
    expect(calcMaxValue([{ data: [10, 50, 30] }, { data: [20, 40] }])).toBe(50);
  });

  it("returns 1 when there is no data", () => {
    expect(calcMaxValue([])).toBe(1);
  });

  it("returns 1 when all values are zero", () => {
    expect(calcMaxValue([{ data: [0, 0] }])).toBe(1);
  });

  it("returns 1 for non-finite max values", () => {
    expect(calcMaxValue([{ data: [Infinity] }])).toBe(1);
  });
});

// ── Retention (from the app's historicalData tests) ──────────────────────────

const emptyStates = { tills: {}, safe: {} } as any;

describe("Historical data retention policy", () => {
  it("adds a new entry to an empty history", () => {
    const now = Date.now();
    const result = applyRetentionPolicy([], { timestamp: now, cashupStates: emptyStates }, now);
    expect(result).toHaveLength(1);
    expect(result[0]?.timestamp).toBe(now);
  });

  it("removes entries older than 1 year", () => {
    const now = Date.now();
    const old = { timestamp: now - MAX_HISTORICAL_AGE - 1, cashupStates: emptyStates };
    const recent = { timestamp: now - 1000, cashupStates: emptyStates };
    const newEntry = { timestamp: now, cashupStates: emptyStates };

    const result = applyRetentionPolicy([old, recent], newEntry, now);

    expect(result.some((e) => e.timestamp === old.timestamp)).toBe(false);
    expect(result.some((e) => e.timestamp === recent.timestamp)).toBe(true);
    expect(result.some((e) => e.timestamp === newEntry.timestamp)).toBe(true);
  });

  it("keeps entries exactly at the 1-year boundary", () => {
    const now = Date.now();
    const boundary = { timestamp: now - MAX_HISTORICAL_AGE, cashupStates: emptyStates };
    const newEntry = { timestamp: now, cashupStates: emptyStates };

    const result = applyRetentionPolicy([boundary], newEntry, now);
    expect(result.some((e) => e.timestamp === boundary.timestamp)).toBe(true);
  });

  it("trims to the most recent 100 entries when limit is exceeded", () => {
    const now = Date.now();
    const existing = Array.from({ length: 100 }, (_, i) => ({
      timestamp: now - (100 - i) * 1000,
      cashupStates: emptyStates,
    }));
    const newEntry = { timestamp: now, cashupStates: emptyStates };

    const result = applyRetentionPolicy(existing, newEntry, now);

    expect(result).toHaveLength(100);
    expect(result.at(-1)?.timestamp).toBe(now);
    expect(result[0]?.timestamp).toBe(existing[1]?.timestamp);
  });

  it("keeps exactly 100 entries without trimming", () => {
    const now = Date.now();
    const existing = Array.from({ length: 99 }, (_, i) => ({
      timestamp: now - (99 - i) * 1000,
      cashupStates: emptyStates,
    }));
    const newEntry = { timestamp: now, cashupStates: emptyStates };

    const result = applyRetentionPolicy(existing, newEntry, now);
    expect(result).toHaveLength(100);
  });

  it("handles empty existing data gracefully", () => {
    const now = Date.now();
    const result = applyRetentionPolicy([], { timestamp: now, cashupStates: emptyStates }, now);
    expect(result).toHaveLength(1);
  });
});

// ── toNumber (from the app's utils tests) ────────────────────────────────────

describe("toNumber", () => {
  it("parses a valid integer string", () => {
    expect(toNumber("42")).toBe(42);
  });

  it("parses a valid float string", () => {
    expect(toNumber("3.50")).toBe(3.5);
  });

  it("returns 0 for null", () => {
    expect(toNumber(null)).toBe(0);
  });

  it("returns 0 for undefined", () => {
    expect(toNumber(undefined)).toBe(0);
  });

  it("returns 0 for an empty string", () => {
    expect(toNumber("")).toBe(0);
  });

  it("returns 0 for a non-numeric string", () => {
    expect(toNumber("abc")).toBe(0);
  });

  it("returns 0 for Infinity", () => {
    expect(toNumber(Infinity)).toBe(0);
  });

  it("returns 0 for NaN", () => {
    expect(toNumber(NaN)).toBe(0);
  });

  it("handles numeric values directly", () => {
    expect(toNumber(10)).toBe(10);
  });

  it("handles negative numbers", () => {
    expect(toNumber(-5)).toBe(-5);
  });

  it("handles whitespace-padded strings", () => {
    expect(toNumber("  7.25  ")).toBe(7.25);
  });
});

// ── Added with the web version ───────────────────────────────────────────────

const states = (total: string): CashupStates => ({
  tills: { a: { inputs: { "50": { qty: "1", total } }, lastUpdated: 0 } },
  safes: {},
  floatAmounts: {},
});

describe("recordSnapshot", () => {
  const t0 = 1_800_000_000_000;

  it("starts the history with the first change", () => {
    const history = recordSnapshot([], states("50"), t0);
    expect(history).toEqual([{ timestamp: t0, cashupStates: states("50") }]);
  });

  it("updates the same point while a count is in progress", () => {
    let history = recordSnapshot([], states("50"), t0);
    history = recordSnapshot(history, states("100"), t0 + 60_000);
    history = recordSnapshot(history, states("150"), t0 + SESSION_GAP + 30_000);
    expect(history).toHaveLength(1);
    expect(history[0]?.timestamp).toBe(t0 + SESSION_GAP + 30_000);
    expect(history[0]?.cashupStates).toEqual(states("150"));
  });

  it("adds a new point once the previous change is a session gap old", () => {
    let history = recordSnapshot([], states("50"), t0);
    history = recordSnapshot(history, states("100"), t0 + SESSION_GAP);
    expect(history.map((entry) => entry.timestamp)).toEqual([t0, t0 + SESSION_GAP]);
  });

  it("ignores a change that changes nothing", () => {
    const history = recordSnapshot([], states("50"), t0);
    expect(recordSnapshot(history, states("50"), t0 + SESSION_GAP * 2)).toBe(history);
  });

  it("still drops points older than a year", () => {
    const old: HistoryEntry = { timestamp: t0 - MAX_HISTORICAL_AGE - 1, cashupStates: states("1") };
    const history = recordSnapshot([old], states("50"), t0);
    expect(history.map((entry) => entry.timestamp)).toEqual([t0]);
  });
});

describe("historySeries", () => {
  const history: HistoryEntry[] = [
    { timestamp: 1, cashupStates: states("50") },
    { timestamp: 2, cashupStates: states("150") },
  ];

  it("plots the total of all tills", () => {
    expect(historySeries(history, "total")).toEqual([
      { timestamp: 1, value: 50 },
      { timestamp: 2, value: 150 },
    ]);
  });

  it("plots one denomination, zero where it was not counted", () => {
    expect(historySeries(history, "50").map((p) => p.value)).toEqual([50, 150]);
    expect(historySeries(history, "20").map((p) => p.value)).toEqual([0, 0]);
  });
});

describe("niceTicks", () => {
  it("ends on a round number at or above the largest value", () => {
    expect(niceTicks(745.9)).toEqual([0, 200, 400, 600, 800]);
    expect(niceTicks(100)).toEqual([0, 25, 50, 75, 100]);
    expect(niceTicks(95)).toEqual([0, 25, 50, 75, 100]);
  });

  it("handles small amounts without float noise", () => {
    expect(niceTicks(0.9)).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });

  it("still gives a scale when there is nothing to plot", () => {
    expect(niceTicks(0)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(niceTicks(Number.NaN).at(-1)).toBe(1);
  });
});
