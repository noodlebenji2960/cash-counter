import { describe, expect, it } from "vitest";
import { denominations, type Denomination } from "./currency";
import {
  MAX_AGE,
  MAX_POINTS,
  SESSION_GAP,
  denominationLine,
  denominationsCounted,
  isEmptyPoint,
  niceTicks,
  othersLine,
  pointTotal,
  recordPoint,
  samePoint,
  totalLine,
  valueAt,
  type CountPoint,
} from "./history";

const t0 = 1_800_000_000_000;
const denom = (cents: number): Denomination => denominations.find((d) => d.cents === cents)!;
/** A count holding this many 50-euro notes. */
const fifties = (timestamp: number, qty: number, others = 0): CountPoint => ({
  timestamp,
  pieces: { "5000": qty },
  others,
});

describe("recordPoint", () => {
  it("starts a line with the first count", () => {
    expect(recordPoint([], fifties(t0, 1))).toEqual([fifties(t0, 1)]);
  });

  it("updates the same point while a count is in progress", () => {
    let points = recordPoint([], fifties(t0, 1));
    points = recordPoint(points, fifties(t0 + 60_000, 2));
    // each change is measured from the one before it, not from the start of the count
    points = recordPoint(points, fifties(t0 + SESSION_GAP + 30_000, 3));
    expect(points).toEqual([fifties(t0 + SESSION_GAP + 30_000, 3)]);
  });

  it("adds a new point once the previous change is a session gap old", () => {
    let points = recordPoint([], fifties(t0, 1));
    points = recordPoint(points, fifties(t0 + SESSION_GAP, 2));
    expect(points.map((point) => point.timestamp)).toEqual([t0, t0 + SESSION_GAP]);
  });

  it("hands back the very same list when nothing changed", () => {
    const points = recordPoint([], fifties(t0, 1));
    expect(recordPoint(points, fifties(t0 + SESSION_GAP * 2, 1))).toBe(points);
  });

  it("drops points older than a year, and keeps one that is exactly a year old", () => {
    const points = recordPoint(
      [fifties(t0 - MAX_AGE - 1, 9), fifties(t0 - MAX_AGE, 8)],
      fifties(t0, 1),
    );
    expect(points.map((point) => point.timestamp)).toEqual([t0 - MAX_AGE, t0]);
  });

  it("keeps only the newest hundred", () => {
    const day = 24 * 60 * 60 * 1000;
    const full = Array.from({ length: MAX_POINTS }, (_, i) =>
      fifties(t0 - (MAX_POINTS - i) * day, i),
    );
    const points = recordPoint(full, fifties(t0, 999));
    expect(points).toHaveLength(MAX_POINTS);
    expect(points[0]).toEqual(full[1]);
    expect(points[points.length - 1]).toEqual(fifties(t0, 999));
  });
});

describe("telling counts apart", () => {
  it("treats a denomination that is missing as none of it", () => {
    expect(
      samePoint({ timestamp: 1, pieces: { "5000": 2, "100": 0 }, others: 0 }, fifties(2, 2)),
    ).toBe(true);
    expect(samePoint(fifties(1, 2), fifties(2, 3))).toBe(false);
  });

  it("tells safes apart by their other items too", () => {
    expect(samePoint(fifties(1, 2, 500), fifties(2, 2, 501))).toBe(false);
  });

  it("knows an empty count", () => {
    expect(isEmptyPoint(fifties(1, 0))).toBe(true);
    expect(isEmptyPoint(fifties(1, 0, 5))).toBe(false);
    expect(isEmptyPoint(fifties(1, 1))).toBe(false);
  });
});

describe("lines for the chart", () => {
  const points: CountPoint[] = [
    { timestamp: 1, pieces: { "5000": 1, "2000": 2, "200": 0 }, others: 0 },
    { timestamp: 2, pieces: { "5000": 3, "1": 7 }, others: 1250 },
  ];

  it("adds up each count, other items included", () => {
    expect(pointTotal(points[1]!, denominations)).toBe(15000 + 7 + 1250);
    expect(totalLine(points, denominations)).toEqual([
      { timestamp: 1, value: 9000 },
      { timestamp: 2, value: 16257 },
    ]);
  });

  it("follows one denomination, zero where it was not counted", () => {
    expect(denominationLine(points, denom(2000)).map((p) => p.value)).toEqual([4000, 0]);
    expect(denominationLine(points, denom(1)).map((p) => p.value)).toEqual([0, 7]);
  });

  it("follows a safe's other items", () => {
    expect(othersLine(points).map((p) => p.value)).toEqual([0, 1250]);
  });

  it("lists only the denominations that were ever counted, highest first", () => {
    expect(denominationsCounted(points, denominations).map((d) => d.cents)).toEqual([
      5000, 2000, 1,
    ]);
  });

  it("reads a line at any moment as its last count at or before it", () => {
    const line = [
      { timestamp: 10, value: 100 },
      { timestamp: 20, value: 200 },
    ];
    expect(valueAt(line, 5)).toBeUndefined();
    expect(valueAt(line, 10)).toBe(100);
    expect(valueAt(line, 15)).toBe(100);
    expect(valueAt(line, 25)).toBe(200);
  });
});

describe("niceTicks", () => {
  it("ends on a round amount at or above the largest value (745.90 → 800.00)", () => {
    expect(niceTicks(74590)).toEqual([0, 20000, 40000, 60000, 80000]);
    expect(niceTicks(10000)).toEqual([0, 2500, 5000, 7500, 10000]);
    expect(niceTicks(9500)).toEqual([0, 2500, 5000, 7500, 10000]);
  });

  it("never splits a cent", () => {
    expect(niceTicks(90)).toEqual([0, 25, 50, 75, 100]);
    expect(niceTicks(9)).toEqual([0, 5, 10]);
    expect(niceTicks(3)).toEqual([0, 1, 2, 3]);
  });

  it("still gives a scale when there is nothing to plot", () => {
    expect(niceTicks(0)).toEqual([0, 1]);
    expect(niceTicks(Number.NaN)).toEqual([0, 1]);
  });
});
