import { describe, expect, it } from "vitest";
import { denominations, type Denomination } from "./currency";
import { isFilledOther, safePieces, safeRowTotal, safeTotals, type SafeRows } from "./safe";

const denom = (cents: number): Denomination => denominations.find((d) => d.cents === cents)!;

describe("safePieces", () => {
  it("counts full rolls plus loose coins", () => {
    // a roll of 2-euro coins holds 25
    expect(safePieces(denom(200), { rolls: 4, loose: 3 })).toBe(103);
  });

  it("counts notes loose only: they are never rolled", () => {
    expect(safePieces(denom(2000), { rolls: 9, loose: 15 })).toBe(15);
  });

  it("is nothing for a row never filled in", () => {
    expect(safePieces(denom(100), undefined)).toBe(0);
  });
});

describe("safeRowTotal", () => {
  it("values rolls by their size (2 rolls of 50c are worth 40.00)", () => {
    expect(safeRowTotal(denom(50), { rolls: 2, loose: 0 })).toBe(4000);
  });

  it("stays exact for small coins (a roll of 1c plus 7)", () => {
    expect(safeRowTotal(denom(1), { rolls: 1, loose: 7 })).toBe(57);
  });
});

describe("safeTotals", () => {
  const rows: SafeRows = {
    "2000": { rolls: 0, loose: 15 }, // 300.00 in loose notes
    "500": { rolls: 0, loose: 22 }, // 110.00 in loose notes
    "200": { rolls: 4, loose: 0 }, // 200.00 in rolls
    "50": { rolls: 2, loose: 13 }, // 40.00 in rolls and 6.50 loose
  };

  it("splits loose notes, loose coins and other items, and adds everything up", () => {
    const totals = safeTotals(rows, [{ id: "a", name: "Vouchers", cents: 3550 }], denominations);
    expect(totals).toEqual({
      looseNotes: 41000,
      looseCoins: 650,
      others: 3550,
      // 410.00 + 6.50 loose, 240.00 in rolls, 35.50 of other items
      grandTotal: 69200,
    });
  });

  it("is all zeros for a safe that has never been counted", () => {
    expect(safeTotals(undefined, undefined, denominations)).toEqual({
      looseNotes: 0,
      looseCoins: 0,
      others: 0,
      grandTotal: 0,
    });
  });
});

describe("isFilledOther", () => {
  it("is filled once it has a name or a value", () => {
    expect(isFilledOther({ id: "a", name: "Vouchers", cents: 0 })).toBe(true);
    expect(isFilledOther({ id: "a", name: "", cents: 500 })).toBe(true);
    expect(isFilledOther({ id: "a", name: "  ", cents: 0 })).toBe(false);
  });
});
