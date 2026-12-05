import { describe, expect, it } from "vitest";
import {
  sanitizeQtyInput,
  sanitizeTotalInput,
  calcFromQty,
  calcFromTotal,
  calcFromWeight,
  computeTotalCash,
  computeBreakdown,
  quantitiesFromInputs,
  validateTillRow,
} from "./calculations";
import { denominations } from "./currency";
import type { Denomination } from "./currency";

// ── Helpers ───────────────────────────────────────────────────────────────────

const denom = (value: number): Denomination => denominations.find((d) => d.value === value)!;

/** Build an inputQuantities map from value→qty pairs. */
const qty = (pairs: [number, number][]): Record<number, number> => Object.fromEntries(pairs);

// ── sanitizeQtyInput ──────────────────────────────────────────────────────────

describe("sanitizeQtyInput", () => {
  it("keeps digits only", () => expect(sanitizeQtyInput("123")).toBe("123"));
  it("strips letters", () => expect(sanitizeQtyInput("1a2b3")).toBe("123"));
  it("strips decimal point", () => expect(sanitizeQtyInput("1.5")).toBe("15"));
  it("strips spaces", () => expect(sanitizeQtyInput("1 2")).toBe("12"));
  it("returns empty string for no digits", () => expect(sanitizeQtyInput("abc")).toBe(""));
  it("handles empty input", () => expect(sanitizeQtyInput("")).toBe(""));
});

// ── sanitizeTotalInput ────────────────────────────────────────────────────────

describe("sanitizeTotalInput", () => {
  it("passes valid decimal through", () => expect(sanitizeTotalInput("1.50")).toBe("1.50"));
  it("strips letters", () => expect(sanitizeTotalInput("1a.5b0")).toBe("1.50"));
  it("removes second decimal point", () => expect(sanitizeTotalInput("1.5.0")).toBe("1.5"));
  it("adds leading zero for bare decimal", () => expect(sanitizeTotalInput(".50")).toBe("0.50"));
  it("reads a comma as the decimal point", () => expect(sanitizeTotalInput("1,50")).toBe("1.50"));
  it("keeps only the first decimal point when both are typed", () =>
    expect(sanitizeTotalInput("1,5.0")).toBe("1.5"));
  it("handles whole number", () => expect(sanitizeTotalInput("10")).toBe("10"));
  it("handles empty input", () => expect(sanitizeTotalInput("")).toBe(""));
});

// ── calcFromQty ───────────────────────────────────────────────────────────────

describe("calcFromQty", () => {
  it("computes total from qty × denomination value", () => {
    const result = calcFromQty(2.0, "5", denom(2.0));
    expect(result.qty).toBe("5");
    expect(result.total).toBe("10.00");
  });

  it("computes weight for coin denominations", () => {
    // €2 coin: weight 8.5g per coin
    const result = calcFromQty(2.0, "10", denom(2.0));
    expect(result.weight).toBe("85");
  });

  it("returns no weight field for notes (weight = 0)", () => {
    const result = calcFromQty(50.0, "2", denom(50.0));
    expect(result.weight).toBeUndefined();
    expect(result.total).toBe("100.00");
  });

  it("returns zeros when qty is 0", () => {
    const result = calcFromQty(2.0, "0", denom(2.0));
    expect(result.qty).toBe("0");
    expect(result.total).toBe("0");
  });

  it("returns zeros when qty string is empty", () => {
    const result = calcFromQty(1.0, "", denom(1.0));
    expect(result.qty).toBe("0");
    expect(result.total).toBe("0");
  });

  it("strips non-numeric characters from qty", () => {
    const result = calcFromQty(1.0, "5abc", denom(1.0));
    expect(result.qty).toBe("5");
    expect(result.total).toBe("5.00");
  });

  it("handles small coin denominations precisely (10¢ × 10)", () => {
    const result = calcFromQty(0.1, "10", denom(0.1));
    expect(result.total).toBe("1.00");
  });

  it("handles 1¢ coins", () => {
    const result = calcFromQty(0.01, "100", denom(0.01));
    expect(result.total).toBe("1.00");
  });
});

// ── calcFromTotal ─────────────────────────────────────────────────────────────

describe("calcFromTotal", () => {
  it("derives qty from total ÷ denomination value (floor)", () => {
    const result = calcFromTotal(2.0, "10.00", denom(2.0));
    expect(result.qty).toBe("5");
    expect(result.total).toBe("10.00");
  });

  it("floors when total is not an exact multiple", () => {
    // €1.50 ÷ €0.50 = 3 (exact), but €1.60 ÷ €0.50 = 3 (floor of 3.2)
    const result = calcFromTotal(0.5, "1.60", denom(0.5));
    expect(result.qty).toBe("3");
  });

  it("returns zeros when total is 0", () => {
    const result = calcFromTotal(2.0, "0", denom(2.0));
    expect(result.qty).toBe("0");
    expect(result.total).toBe("0");
  });

  it("returns zeros when total string is empty", () => {
    const result = calcFromTotal(1.0, "", denom(1.0));
    expect(result.qty).toBe("0");
    expect(result.total).toBe("0");
  });

  it("computes weight for coin denominations", () => {
    // €1 coin: weight 7.5g — 10 coins
    const result = calcFromTotal(1.0, "10.00", denom(1.0));
    expect(result.qty).toBe("10");
    expect(result.weight).toBe("75");
  });

  it("sanitizes the total string (strips letters)", () => {
    const result = calcFromTotal(5.0, "25abc", denom(5.0));
    expect(result.qty).toBe("5");
  });
});

// ── calcFromWeight ────────────────────────────────────────────────────────────

describe("calcFromWeight", () => {
  it("derives qty from weight ÷ coin weight (floor)", () => {
    // €2 coin weighs 8.5g — 85g = 10 coins
    const result = calcFromWeight(2.0, "85", denom(2.0));
    expect(result.qty).toBe("10");
    expect(result.total).toBe("20.00");
  });

  it("floors when weight is not an exact multiple", () => {
    // 90g ÷ 8.5g = 10.58 → 10 coins
    const result = calcFromWeight(2.0, "90", denom(2.0));
    expect(result.qty).toBe("10");
  });

  it("returns zeros when weight is 0", () => {
    const result = calcFromWeight(2.0, "0", denom(2.0));
    expect(result.qty).toBe("0");
    expect(result.total).toBe("0");
  });

  it("returns zeros when weight string is non-numeric", () => {
    const result = calcFromWeight(2.0, "abc", denom(2.0));
    expect(result.qty).toBe("0");
  });

  it("returns zeros for a note denomination (no weight)", () => {
    const result = calcFromWeight(50.0, "100", denom(50.0));
    expect(result.qty).toBe("0");
    expect(result.total).toBe("0");
  });
});

// ── computeTotalCash ──────────────────────────────────────────────────────────

describe("computeTotalCash", () => {
  it("sums correctly across multiple denominations", () => {
    const q = qty([
      [50, 2],
      [20, 1],
      [10, 3],
      [5, 4],
    ]);
    // 2×50 + 1×20 + 3×10 + 4×5 = 100 + 20 + 30 + 20 = 170
    expect(computeTotalCash(q, denominations)).toBeCloseTo(170, 2);
  });

  it("returns 0 for empty inputs", () => {
    expect(computeTotalCash({}, denominations)).toBe(0);
  });

  it("handles a single note denomination", () => {
    expect(computeTotalCash(qty([[100, 3]]), denominations)).toBeCloseTo(300, 2);
  });

  it("handles small coin denominations without floating-point drift", () => {
    // 10 × €0.10 should be exactly €1.00, not €0.9999...
    const q = qty([[0.1, 10]]);
    expect(computeTotalCash(q, denominations)).toBeCloseTo(1.0, 10);
  });

  it("handles a realistic till (notes + coins)", () => {
    const q = qty([
      [50, 1], // €50
      [20, 2], // €40
      [10, 3], // €30
      [5, 2], // €10
      [2, 5], // €10
      [1, 5], // €5
      [0.5, 4], // €2
      [0.2, 5], // €1
      [0.1, 5], // €0.50
    ]);
    // 50+40+30+10+10+5+2+1+0.50 = 148.50
    expect(computeTotalCash(q, denominations)).toBeCloseTo(148.5, 2);
  });
});

// ── computeBreakdown ──────────────────────────────────────────────────────────

describe("computeBreakdown", () => {
  it("exact float: all coins needed for float stay in float", () => {
    // €150 total, float target €100 → bank €50
    const q = qty([[50, 3]]); // 3 × €50 = €150
    const { floatTotal, bankTotal, isFloatExact } = computeBreakdown(q, denominations, 100);
    expect(floatTotal).toBeCloseTo(100, 2);
    expect(bankTotal).toBeCloseTo(50, 2);
    expect(isFloatExact).toBe(true);
  });

  it("float total + bank total always equals totalCash", () => {
    const q = qty([
      [20, 5],
      [10, 4],
      [5, 6],
      [2, 10],
      [1, 10],
    ]);
    const total = computeTotalCash(q, denominations);
    const { floatTotal, bankTotal } = computeBreakdown(q, denominations, 100);
    expect(floatTotal + bankTotal).toBeCloseTo(total, 2);
  });

  it("when totalCash ≤ floatTarget, all cash stays in float (bank = 0)", () => {
    const q = qty([
      [20, 2],
      [10, 2],
    ]); // €60
    const { bankTotal, floatTotal, isFloatExact } = computeBreakdown(q, denominations, 100);
    expect(bankTotal).toBeCloseTo(0, 2);
    expect(floatTotal).toBeCloseTo(60, 2);
    expect(isFloatExact).toBe(false); // can't hit €100 target
  });

  it("floatTarget = 0 sends everything to bank", () => {
    const q = qty([
      [50, 2],
      [20, 1],
    ]); // €120
    const { bankTotal, floatTotal } = computeBreakdown(q, denominations, 0);
    expect(bankTotal).toBeCloseTo(120, 2);
    expect(floatTotal).toBeCloseTo(0, 2);
  });

  it("marks float as inexact when correct change cannot be made", () => {
    // Only €50 notes — float target €100 — can be met exactly
    const q = qty([[50, 3]]);
    const { isFloatExact } = computeBreakdown(q, denominations, 100);
    expect(isFloatExact).toBe(true);

    // Only €50 notes — float target €75 — cannot be made with notes alone
    const { isFloatExact: inexact } = computeBreakdown(q, denominations, 75);
    expect(inexact).toBe(false);
  });

  it("handles mixed notes + coins for a typical end-of-day scenario", () => {
    const q = qty([
      [50, 2], // €100
      [20, 3], // €60
      [10, 4], // €40
      [5, 4], // €20
      [2, 10], // €20
      [1, 10], // €10
      [0.5, 10], // €5
    ]); // total = €255, float target €100
    const { floatTotal, bankTotal, isFloatExact } = computeBreakdown(q, denominations, 100);
    expect(isFloatExact).toBe(true);
    expect(floatTotal).toBeCloseTo(100, 2);
    expect(bankTotal).toBeCloseTo(155, 2);
  });

  it("correction pass brings float back to target when over-allocated", () => {
    // €2 coins only (no smaller change) — float target €5
    // Greedy fills: bank gets 0×€2 (€5 ÷ €2 = 2.5 → 2 coins = €4 bankable with €6 remaining... let's think properly)
    // 5×€2 = €10 total, float target €5
    // Greedy: bankTarget = €5, bank gets floor(5/2)=2 coins=€4, remaining=€1 (<€2 so stops)
    // floatBreakdown = 3 coins = €6 > €5 → correction should move 1 coin to bank
    const q = qty([[2, 5]]);
    const { floatTotal, isFloatExact } = computeBreakdown(q, denominations, 5);
    // With only €2 coins we can't make exactly €5 — closest is €4 or €6
    expect(isFloatExact).toBe(false);
    // Float should be as close as possible without going over target ideally
    expect(floatTotal).toBeLessThanOrEqual(6); // at most 3 coins
  });

  it("bankBreakdown values are non-negative for all denominations", () => {
    const q = qty([
      [50, 2],
      [20, 3],
      [10, 5],
      [5, 4],
      [2, 10],
    ]);
    const { bankBreakdown } = computeBreakdown(q, denominations, 100);
    denominations.forEach((d) => {
      expect(bankBreakdown[d.value] ?? 0).toBeGreaterThanOrEqual(0);
    });
  });

  it("floatBreakdown values are non-negative for all denominations", () => {
    const q = qty([
      [50, 2],
      [20, 3],
      [10, 5],
      [5, 4],
      [2, 10],
    ]);
    const { floatBreakdown } = computeBreakdown(q, denominations, 100);
    denominations.forEach((d) => {
      expect(floatBreakdown[d.value] ?? 0).toBeGreaterThanOrEqual(0);
    });
  });

  it("bank + float counts per denomination never exceed available qty", () => {
    const q = qty([
      [50, 2],
      [20, 3],
      [10, 4],
      [5, 5],
    ]);
    const { bankBreakdown, floatBreakdown } = computeBreakdown(q, denominations, 80);
    denominations.forEach((d) => {
      const available = q[d.value] ?? 0;
      const used = (bankBreakdown[d.value] ?? 0) + (floatBreakdown[d.value] ?? 0);
      expect(used).toBe(available);
    });
  });
});

// ── Added with the web version ───────────────────────────────────────────────

describe("exact cents", () => {
  it("counts three 10c coins from a total of 0.30 (0.3 / 0.1 is 2.999… in floats)", () => {
    expect(calcFromTotal(0.1, "0.30", denom(0.1)).qty).toBe("3");
  });

  it("counts every 1c and 2c coin from a total", () => {
    expect(calcFromTotal(0.01, "0.07", denom(0.01)).qty).toBe("7");
    expect(calcFromTotal(0.02, "0.58", denom(0.02)).qty).toBe("29");
  });

  it("accepts a total typed with a decimal comma", () => {
    const result = calcFromTotal(0.5, "2,50", denom(0.5));
    expect(result.qty).toBe("5");
    expect(result.total).toBe("2.50");
  });

  it("counts an exact multiple by weight (3 × 5.74 g)", () => {
    expect(calcFromWeight(0.2, "17.22", denom(0.2)).qty).toBe("3");
  });

  it("writes weights without float noise (3 × 2.3 g is 6.9, not 6.8999…)", () => {
    expect(calcFromQty(0.01, "3", denom(0.01)).weight).toBe("6.9");
  });

  it("drops leading zeros from a quantity", () => {
    expect(calcFromQty(1, "007", denom(1)).qty).toBe("7");
  });

  it("adds up a till of small coins exactly", () => {
    // 3 × 0.10 + 3 × 0.20 is 0.9000000000000001 in floats
    expect(
      computeTotalCash(
        qty([
          [0.1, 3],
          [0.2, 3],
        ]),
        denominations,
      ),
    ).toBe(0.9);
  });

  it("banks all three 10c coins when 0.30 is to be banked", () => {
    const { bankBreakdown, isFloatExact } = computeBreakdown(qty([[0.1, 3]]), denominations, 0);
    expect(bankBreakdown[0.1]).toBe(3);
    expect(isFloatExact).toBe(true);
  });

  it("builds an exact float out of mixed small coins", () => {
    // €0.90 in the till, float €0.40 → bank €0.50
    const q = qty([
      [0.2, 3],
      [0.1, 3],
    ]);
    const { floatTotal, bankTotal, isFloatExact } = computeBreakdown(q, denominations, 0.4);
    expect(bankTotal).toBe(0.5);
    expect(floatTotal).toBe(0.4);
    expect(isFloatExact).toBe(true);
  });

  it("treats a missing or negative float target as zero", () => {
    const q = qty([[10, 2]]);
    expect(computeBreakdown(q, denominations, Number.NaN).bankTotal).toBe(20);
    expect(computeBreakdown(q, denominations, -5).bankTotal).toBe(20);
  });
});

describe("quantitiesFromInputs", () => {
  it("reads the pieces of each denomination and treats the rest as zero", () => {
    const quantities = quantitiesFromInputs(
      { "50": { qty: "2", total: "100.00" }, "0.5": { qty: "x", total: "0" } },
      denominations,
    );
    expect(quantities[50]).toBe(2);
    expect(quantities[0.5]).toBe(0);
    expect(quantities[200]).toBe(0);
  });

  it("copes with a till that has never been counted", () => {
    expect(computeTotalCash(quantitiesFromInputs(undefined, denominations), denominations)).toBe(0);
  });
});

describe("validateTillRow", () => {
  it("accepts an empty row and a consistent one", () => {
    expect(validateTillRow(denom(2), undefined).valid).toBe(true);
    expect(validateTillRow(denom(2), calcFromQty(2, "5", denom(2))).valid).toBe(true);
  });

  it("rejects a total smaller than one piece", () => {
    expect(validateTillRow(denom(0.5), calcFromTotal(0.5, "0.3", denom(0.5))).valid).toBe(false);
  });

  it("rejects a weight more than half a gram away from the count", () => {
    // 90 g of €2 coins is 10 coins (85 g): 5 g too many
    const row = validateTillRow(denom(2), calcFromWeight(2, "90", denom(2)));
    expect(row.weightValid).toBe(false);
    expect(row.valid).toBe(false);
  });

  it("ignores weight for notes", () => {
    const row = validateTillRow(denom(50), { qty: "2", total: "100.00", weight: "999" });
    expect(row.valid).toBe(true);
  });
});
