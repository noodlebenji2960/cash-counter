import { describe, expect, it } from "vitest";
import { denominations } from "./currency";
import {
  MAX_AGE,
  MAX_POINTS,
  SESSION_GAP,
  historySeries,
  niceTicks,
  recordPoint,
  sameCents,
  samePieces,
  type History,
  type TillsPoint,
} from "./history";

const t0 = 1_800_000_000_000;
/** A count of the tills holding this many 50-euro notes. */
const fifties = (timestamp: number, qty: number): TillsPoint => ({
  timestamp,
  pieces: { "5000": qty },
});

describe("recordPoint", () => {
  it("starts the history with the first count", () => {
    expect(recordPoint([], fifties(t0, 1), samePieces)).toEqual([fifties(t0, 1)]);
  });

  it("updates the same point while a count is in progress", () => {
    let points = recordPoint([], fifties(t0, 1), samePieces);
    points = recordPoint(points, fifties(t0 + 60_000, 2), samePieces);
    // each change is measured from the one before it, not from the start of the count
    points = recordPoint(points, fifties(t0 + SESSION_GAP + 30_000, 3), samePieces);
    expect(points).toEqual([fifties(t0 + SESSION_GAP + 30_000, 3)]);
  });

  it("adds a new point once the previous change is a session gap old", () => {
    let points = recordPoint([], fifties(t0, 1), samePieces);
    points = recordPoint(points, fifties(t0 + SESSION_GAP, 2), samePieces);
    expect(points.map((point) => point.timestamp)).toEqual([t0, t0 + SESSION_GAP]);
  });

  it("hands back the very same list when nothing changed", () => {
    const points = recordPoint([], fifties(t0, 1), samePieces);
    expect(recordPoint(points, fifties(t0 + SESSION_GAP * 2, 1), samePieces)).toBe(points);
  });

  it("drops points older than a year, and keeps one that is exactly a year old", () => {
    const tooOld = fifties(t0 - MAX_AGE - 1, 9);
    const justInTime = fifties(t0 - MAX_AGE, 8);
    const points = recordPoint([tooOld, justInTime], fifties(t0, 1), samePieces);
    expect(points.map((point) => point.timestamp)).toEqual([t0 - MAX_AGE, t0]);
  });

  it("keeps only the newest hundred", () => {
    const day = 24 * 60 * 60 * 1000;
    const full = Array.from({ length: MAX_POINTS }, (_, i) =>
      fifties(t0 - (MAX_POINTS - i) * day, i),
    );
    const points = recordPoint(full, fifties(t0, 999), samePieces);
    expect(points).toHaveLength(MAX_POINTS);
    expect(points[0]).toEqual(full[1]);
    expect(points[points.length - 1]).toEqual(fifties(t0, 999));
  });
});

describe("telling counts apart", () => {
  it("treats a denomination that is missing as none of it", () => {
    expect(samePieces({ timestamp: 1, pieces: { "5000": 2, "100": 0 } }, fifties(2, 2))).toBe(true);
    expect(samePieces(fifties(1, 2), fifties(2, 3))).toBe(false);
    expect(samePieces(fifties(1, 2), { timestamp: 2, pieces: { "5000": 2, "100": 1 } })).toBe(
      false,
    );
  });

  it("compares safes by what they held", () => {
    expect(sameCents({ timestamp: 1, cents: 500 }, { timestamp: 2, cents: 500 })).toBe(true);
    expect(sameCents({ timestamp: 1, cents: 500 }, { timestamp: 2, cents: 501 })).toBe(false);
  });
});

describe("historySeries", () => {
  const history: History = {
    tills: [
      { timestamp: 1, pieces: { "5000": 1, "2000": 2 } },
      { timestamp: 2, pieces: { "5000": 3 } },
    ],
    safes: [{ timestamp: 5, cents: 123456 }],
  };

  it("plots what all the tills held", () => {
    expect(historySeries(history, "tills", denominations)).toEqual([
      { timestamp: 1, value: 9000 },
      { timestamp: 2, value: 15000 },
    ]);
  });

  it("plots one denomination, zero where it was not counted", () => {
    expect(historySeries(history, "2000", denominations).map((p) => p.value)).toEqual([4000, 0]);
    expect(historySeries(history, "100", denominations).map((p) => p.value)).toEqual([0, 0]);
  });

  it("plots nothing but zeros for a denomination that does not exist", () => {
    expect(historySeries(history, "300", denominations).map((p) => p.value)).toEqual([0, 0]);
  });

  it("plots what all the safes held, on its own dates", () => {
    expect(historySeries(history, "safes", denominations)).toEqual([
      { timestamp: 5, value: 123456 },
    ]);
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
