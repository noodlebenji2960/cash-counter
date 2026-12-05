import { describe, expect, it } from "vitest";
import { denominations, findDenomination } from "./currency";
import { computeSafeTotals, isFilledOther, safeDenominationTotal, safePieces } from "./safe";
import type { SafeInputs } from "./types";

const denom = (value: number) => findDenomination(value)!;

describe("safePieces", () => {
  it("counts full rolls plus loose coins", () => {
    // a roll of €2 holds 25
    expect(safePieces(denom(2), { rolls: "4", loose: "3" })).toBe(103);
  });

  it("counts notes loose only, whatever is in the rolls field", () => {
    expect(safePieces(denom(20), { rolls: "9", loose: "15" })).toBe(15);
  });

  it("treats empty and missing input as nothing", () => {
    expect(safePieces(denom(1), { rolls: "", loose: "" })).toBe(0);
    expect(safePieces(denom(1), undefined)).toBe(0);
  });
});

describe("safeDenominationTotal", () => {
  it("values rolls by their size (2 rolls of 50c = €40)", () => {
    expect(safeDenominationTotal(denom(0.5), { rolls: "2", loose: "0" })).toBe(40);
  });

  it("stays exact for small coins (a roll of 1c plus 7)", () => {
    expect(safeDenominationTotal(denom(0.01), { rolls: "1", loose: "7" })).toBe(0.57);
  });
});

describe("computeSafeTotals", () => {
  const inputs: SafeInputs = {
    "20": { rolls: "", loose: "15" }, // €300 loose notes
    "5": { rolls: "", loose: "22" }, // €110 loose notes
    "2": { rolls: "4", loose: "" }, // €200 in rolls
    "0.5": { rolls: "2", loose: "13" }, // €40 in rolls + €6.50 loose
  };

  it("splits loose notes, loose coins and other items, and adds everything up", () => {
    const totals = computeSafeTotals(
      inputs,
      [{ id: "a", name: "Vouchers", value: "35.5" }],
      denominations,
    );
    expect(totals.looseBillsTotal).toBe(410);
    expect(totals.looseCoinsTotal).toBe(6.5);
    expect(totals.denominationsTotal).toBe(656.5);
    expect(totals.othersTotal).toBe(35.5);
    expect(totals.grandTotal).toBe(692);
  });

  it("ignores other items without a usable value", () => {
    const totals = computeSafeTotals(
      {},
      [
        { id: "a", name: "Note to self", value: "" },
        { id: "b", name: "Half typed", value: "." },
        { id: "c", name: "Cheque", value: "10.10" },
      ],
      denominations,
    );
    expect(totals.othersTotal).toBe(10.1);
    expect(totals.grandTotal).toBe(10.1);
  });

  it("is all zeros for a safe that has never been counted", () => {
    expect(computeSafeTotals(undefined, undefined, denominations)).toEqual({
      denominationsTotal: 0,
      looseCoinsTotal: 0,
      looseBillsTotal: 0,
      othersTotal: 0,
      grandTotal: 0,
    });
  });
});

describe("isFilledOther", () => {
  it("is filled once it has a name or a value", () => {
    expect(isFilledOther({ id: "a", name: "Vouchers", value: "" })).toBe(true);
    expect(isFilledOther({ id: "a", name: "", value: "5" })).toBe(true);
    expect(isFilledOther({ id: "a", name: "  ", value: "" })).toBe(false);
  });
});
