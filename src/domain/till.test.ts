import { describe, expect, it } from "vitest";
import { denominations, type Denomination } from "./currency";
import { MAX_QTY } from "./money";
import {
  piecesTotal,
  rowFromQty,
  rowFromTotal,
  rowFromWeight,
  rowProblem,
  rowText,
  tillPieces,
  tillTotal,
} from "./till";

/** The denomination worth this many cents. */
const denom = (cents: number): Denomination => denominations.find((d) => d.cents === cents)!;

describe("rowFromQty", () => {
  it("is the number of pieces typed", () => {
    expect(rowFromQty("5")).toEqual({ qty: 5 });
    expect(rowFromQty("007")).toEqual({ qty: 7 });
  });

  it("is an empty row for nothing or zero", () => {
    expect(rowFromQty("")).toEqual({ qty: 0 });
    expect(rowFromQty("0")).toEqual({ qty: 0 });
  });
});

describe("rowFromTotal", () => {
  it("works out the pieces a total pays for", () => {
    expect(rowFromTotal(denom(200), "10.00")).toEqual({ qty: 5 });
    expect(rowFromTotal(denom(5000), "150")).toEqual({ qty: 3 });
  });

  it("counts small coins exactly (0.3 / 0.1 is 2.999… in floats)", () => {
    expect(rowFromTotal(denom(10), "0.30")).toEqual({ qty: 3 });
    expect(rowFromTotal(denom(1), "0.07")).toEqual({ qty: 7 });
    expect(rowFromTotal(denom(2), "0.58")).toEqual({ qty: 29 });
  });

  it("accepts a decimal comma", () => {
    expect(rowFromTotal(denom(50), "2,50")).toEqual({ qty: 5 });
  });

  it("keeps a total that is not a whole number of pieces, to say so", () => {
    // 5.00 in 2-euro coins: two coins and a euro that cannot be there
    expect(rowFromTotal(denom(200), "5")).toEqual({ qty: 2, typedTotal: "5" });
    // less than one piece
    expect(rowFromTotal(denom(50), "0.3")).toEqual({ qty: 0, typedTotal: "0.3" });
  });

  it("is an empty row for nothing, zero or rubbish", () => {
    expect(rowFromTotal(denom(200), "")).toEqual({ qty: 0 });
    expect(rowFromTotal(denom(200), "0")).toEqual({ qty: 0 });
    expect(rowFromTotal(denom(200), "abc")).toEqual({ qty: 0 });
  });

  it("stops at the most a row can hold, and keeps what was typed", () => {
    expect(rowFromTotal(denom(1), "99999999")).toEqual({ qty: MAX_QTY, typedTotal: "99999999" });
  });
});

describe("rowFromWeight", () => {
  it("works out the pieces from what they weigh", () => {
    // a 2-euro coin weighs 8.5 g
    expect(rowFromWeight(denom(200), "85")).toEqual({ qty: 10, typedWeight: "85" });
    // three 20c coins weigh exactly 17.22 g
    expect(rowFromWeight(denom(20), "17.22")).toEqual({ qty: 3, typedWeight: "17.22" });
  });

  it("takes the nearest number of pieces, because scales round and coins wear", () => {
    // seven 20c coins weigh 40.18 g; a kitchen scale shows 40
    expect(rowFromWeight(denom(20), "40").qty).toBe(7);
    expect(rowFromWeight(denom(20), "40.1").qty).toBe(7);
    // a hundred 2-euro coins weigh 850 g; a gram short is still a hundred
    expect(rowFromWeight(denom(200), "849").qty).toBe(100);
  });

  it("is an empty row for nothing, zero or rubbish", () => {
    expect(rowFromWeight(denom(200), "")).toEqual({ qty: 0 });
    expect(rowFromWeight(denom(200), "0")).toEqual({ qty: 0 });
    expect(rowFromWeight(denom(200), "abc")).toEqual({ qty: 0 });
  });

  it("is an empty row for notes, which are not weighed", () => {
    expect(rowFromWeight(denom(5000), "100")).toEqual({ qty: 0 });
  });
});

describe("rowProblem", () => {
  it("finds nothing wrong with an empty row or one filled in by pieces", () => {
    expect(rowProblem(denom(200), undefined, true)).toBeUndefined();
    expect(rowProblem(denom(200), rowFromQty("5"), true)).toBeUndefined();
    expect(rowProblem(denom(200), rowFromTotal(denom(200), "10"), true)).toBeUndefined();
  });

  it("says when a total is not a whole number of pieces", () => {
    expect(rowProblem(denom(200), rowFromTotal(denom(200), "5"), false)).toEqual({
      kind: "totalNotMultiple",
    });
  });

  it("says when a total is more pieces than a row holds", () => {
    expect(rowProblem(denom(1), rowFromTotal(denom(1), "99999999"), false)).toEqual({
      kind: "tooMany",
    });
  });

  it("accepts a weight close to a whole number of pieces", () => {
    expect(rowProblem(denom(20), rowFromWeight(denom(20), "40"), true)).toBeUndefined();
    expect(rowProblem(denom(200), rowFromWeight(denom(200), "849"), true)).toBeUndefined();
  });

  it("says between which two counts a weight falls when it could be either", () => {
    // 90 g of 2-euro coins is 10.6 coins
    expect(rowProblem(denom(200), rowFromWeight(denom(200), "90"), true)).toEqual({
      kind: "weightBetween",
      low: 10,
      high: 11,
    });
  });

  it("leaves weights alone while the weight column is hidden", () => {
    expect(rowProblem(denom(200), rowFromWeight(denom(200), "90"), false)).toBeUndefined();
  });
});

describe("rowText", () => {
  it("shows nothing for an empty row", () => {
    expect(rowText(denom(200), undefined)).toEqual({ qty: "", total: "", weight: "" });
    expect(rowText(denom(200), { qty: 0 })).toEqual({ qty: "", total: "", weight: "" });
  });

  it("works the total and the weight out from the pieces", () => {
    expect(rowText(denom(200), { qty: 10 })).toEqual({ qty: "10", total: "20.00", weight: "85" });
    expect(rowText(denom(10), { qty: 10 }).total).toBe("1.00");
  });

  it("writes weights without float noise (3 × 2.3 g is 6.9, not 6.8999…)", () => {
    expect(rowText(denom(1), { qty: 3 }).weight).toBe("6.9");
  });

  it("has no weight for notes", () => {
    expect(rowText(denom(5000), { qty: 2 })).toEqual({ qty: "2", total: "100.00", weight: "" });
  });

  it("shows what was typed where that is what the row was filled in from", () => {
    expect(rowText(denom(200), { qty: 2, typedTotal: "5" }).total).toBe("5");
    expect(rowText(denom(20), { qty: 7, typedWeight: "40.1" })).toEqual({
      qty: "7",
      total: "1.40",
      weight: "40.1",
    });
  });
});

describe("adding up a till", () => {
  const rows = {
    "5000": { qty: 1 },
    "2000": { qty: 2 },
    "1000": { qty: 3 },
    "500": { qty: 2 },
    "200": { qty: 5 },
    "100": { qty: 5 },
    "50": { qty: 4 },
    "20": { qty: 5 },
    "10": { qty: 5 },
  };

  it("lists the pieces of every denomination, zero where none were counted", () => {
    const pieces = tillPieces(rows, denominations);
    expect(Object.keys(pieces)).toHaveLength(denominations.length);
    expect(pieces["5000"]).toBe(1);
    expect(pieces["20000"]).toBe(0);
  });

  it("adds a realistic till up in cents", () => {
    // 50 + 40 + 30 + 10 + 10 + 5 + 2 + 1 + 0.50
    expect(tillTotal(rows, denominations)).toBe(14850);
  });

  it("adds small coins exactly (3 × 0.10 + 3 × 0.20 is 0.9000000000000001 in floats)", () => {
    expect(piecesTotal({ "10": 3, "20": 3 }, denominations)).toBe(90);
  });

  it("counts by pieces even where a typed total disagrees", () => {
    expect(tillTotal({ "200": { qty: 2, typedTotal: "5" } }, denominations)).toBe(400);
  });

  it("is zero for a till that has never been counted", () => {
    expect(tillTotal(undefined, denominations)).toBe(0);
    expect(tillTotal({}, denominations)).toBe(0);
  });
});
