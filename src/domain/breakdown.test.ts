import { describe, expect, it } from "vitest";
import { splitFloat } from "./breakdown";
import { denomKey, denominations } from "./currency";
import type { Pieces } from "./money";

/** Leave out the denominations nothing was kept or banked of. */
const some = (pieces: Pieces): Pieces =>
  Object.fromEntries(Object.entries(pieces).filter(([, qty]) => qty > 0));

describe("splitFloat", () => {
  it("banks what is over the float, largest pieces first", () => {
    // 2×50 + 3×20 + 4×10 + 4×5 + 10×2 + 10×1 + 10×0.50 = 255, float 100
    const split = splitFloat(
      { "5000": 2, "2000": 3, "1000": 4, "500": 4, "200": 10, "100": 10, "50": 10 },
      denominations,
      10000,
    );
    expect(split.outcome).toBe("exact");
    expect(split.floatTotal).toBe(10000);
    expect(split.bankTotal).toBe(15500);
    expect(some(split.bank)).toEqual({ "5000": 2, "2000": 2, "1000": 1, "500": 1 });
  });

  it("keeps the change in the float", () => {
    const split = splitFloat({ "5000": 3, "100": 50 }, denominations, 5000);
    expect(some(split.float)).toEqual({ "100": 50 });
    expect(some(split.bank)).toEqual({ "5000": 3 });
  });

  it("accounts for every piece: kept plus banked is what was counted", () => {
    const pieces: Pieces = { "5000": 2, "2000": 3, "1000": 4, "500": 5, "20": 7 };
    const split = splitFloat(pieces, denominations, 8000);
    for (const d of denominations) {
      const key = denomKey(d);
      expect(split.float[key]! + split.bank[key]!).toBe(pieces[key] ?? 0);
      expect(split.float[key]).toBeGreaterThanOrEqual(0);
      expect(split.bank[key]).toBeGreaterThanOrEqual(0);
    }
    expect(split.floatTotal + split.bankTotal).toBe(100 * (100 + 60 + 40 + 25) + 140);
  });

  it("stays exact with small coins", () => {
    // 0.90 in the till, float 0.40
    const split = splitFloat({ "20": 3, "10": 3 }, denominations, 40);
    expect(split.outcome).toBe("exact");
    expect(split.bankTotal).toBe(50);
    expect(split.floatTotal).toBe(40);
  });

  it("sends everything to the bank when there is no float", () => {
    const split = splitFloat({ "5000": 2, "2000": 1 }, denominations, 0);
    expect(split.outcome).toBe("exact");
    expect(split.bankTotal).toBe(12000);
    expect(split.floatTotal).toBe(0);
  });

  it("treats a missing or negative float as none", () => {
    expect(splitFloat({ "1000": 2 }, denominations, Number.NaN).bankTotal).toBe(2000);
    expect(splitFloat({ "1000": 2 }, denominations, -500).bankTotal).toBe(2000);
  });

  it("keeps everything, and says the till is short, when it holds less than its float", () => {
    const split = splitFloat({ "2000": 2, "1000": 2 }, denominations, 10000);
    expect(split.outcome).toBe("short");
    expect(split.bankTotal).toBe(0);
    expect(split.floatTotal).toBe(6000);
    expect(some(split.float)).toEqual({ "2000": 2, "1000": 2 });
  });

  it("is exact, with nothing to bank, when the till holds just its float", () => {
    const split = splitFloat({ "5000": 2 }, denominations, 10000);
    expect(split.outcome).toBe("exact");
    expect(split.bankTotal).toBe(0);
  });

  it("is short, with nothing at all, for an empty till", () => {
    const split = splitFloat({}, denominations, 10000);
    expect(split.outcome).toBe("short");
    expect(split.floatTotal).toBe(0);
  });

  describe("when banking the largest pieces first does not come out", () => {
    it("finds the choice of pieces that does", () => {
      // 160 in the till, float 100: banking a 50 leaves 10 to bank and only 20s to do it
      // with. Banking the three 20s instead leaves exactly 100.
      const split = splitFloat({ "5000": 2, "2000": 3 }, denominations, 10000);
      expect(split.outcome).toBe("exact");
      expect(some(split.bank)).toEqual({ "2000": 3 });
      expect(some(split.float)).toEqual({ "5000": 2 });
    });

    it("gets as close as the pieces allow when nothing comes out, and says the float is over", () => {
      // three 50s cannot leave 75: the nearest is 100
      const split = splitFloat({ "5000": 3 }, denominations, 7500);
      expect(split.outcome).toBe("over");
      expect(split.floatTotal).toBe(10000);
      expect(split.bankTotal).toBe(5000);
    });

    it("gets closer than banking the largest first would", () => {
      // 1×50 + 4×20 = 130, float 45. Largest first banks the 50 and one 20, leaving 60.
      // Keeping the 50 and banking all the 20s leaves 50, only 5 over.
      const split = splitFloat({ "5000": 1, "2000": 4 }, denominations, 4500);
      expect(split.outcome).toBe("over");
      expect(split.floatTotal).toBe(5000);
      expect(some(split.bank)).toEqual({ "2000": 4 });
    });

    it("works with coins alone", () => {
      // five 2-euro coins, float 5: 4 or 6, never 5
      const split = splitFloat({ "200": 5 }, denominations, 500);
      expect(split.outcome).toBe("over");
      expect(split.floatTotal).toBe(600);
      expect(some(split.bank)).toEqual({ "200": 2 });
    });

    it("gives up searching on a float too large to search, and banks largest first", () => {
      // a float of 60,000.00 out of three hundred and one 200s and a 50
      const split = splitFloat({ "20000": 301, "5000": 1 }, denominations, 6_000_000 - 2500);
      expect(split.outcome).toBe("over");
      expect(split.floatTotal).toBe(6_000_000);
      expect(some(split.bank)).toEqual({ "20000": 1, "5000": 1 });
    });
  });

  it("always keeps the smallest float that reaches the target, made of the smallest pieces", () => {
    // Checked against trying every possible choice, on a few hundred small tills.
    const kinds = denominations.filter((d) => [5000, 2000, 1000, 500, 200].includes(d.cents));
    let seed = 20261205;
    const random = (below: number): number => {
      seed = (seed * 1664525 + 1013904223) % 2 ** 32;
      return Math.floor((seed / 2 ** 32) * below);
    };

    for (let round = 0; round < 400; round++) {
      const counts = kinds.map(() => random(4));
      const total = kinds.reduce((sum, d, i) => sum + counts[i]! * d.cents, 0);
      const target = random(total / 100 + 1) * 100;
      if (total <= target) continue;

      // Every way of choosing pieces for the float, largest denomination first.
      let best: { sum: number; kept: number[] } | undefined;
      const choose = (index: number, kept: number[], sum: number): void => {
        if (index === kinds.length) {
          // Visited in order of fewest large pieces first, so the first of equals stays.
          if (sum >= target && (!best || sum < best.sum)) best = { sum, kept };
          return;
        }
        for (let k = 0; k <= counts[index]!; k++) {
          choose(index + 1, [...kept, k], sum + k * kinds[index]!.cents);
        }
      };
      choose(0, [], 0);

      const pieces = Object.fromEntries(kinds.map((d, i) => [denomKey(d), counts[i]!]));
      const split = splitFloat(pieces, denominations, target);
      const what = `counts ${counts.join(",")} with a float of ${target}`;
      expect(split.floatTotal, what).toBe(best!.sum);
      expect(
        kinds.map((d) => split.float[denomKey(d)]),
        what,
      ).toEqual(best!.kept);
    }
  });

  it("does not depend on the order the denominations are listed in", () => {
    const pieces: Pieces = { "5000": 2, "2000": 3, "100": 7 };
    const reversed = [...denominations].reverse();
    expect(splitFloat(pieces, reversed, 10000)).toEqual(splitFloat(pieces, denominations, 10000));
  });
});
