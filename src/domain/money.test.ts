import { describe, expect, it } from "vitest";
import {
  MAX_QTY,
  decimalOnly,
  digitsOnly,
  moneyOnly,
  parseCents,
  fieldAmount,
  parseQty,
  plainAmount,
} from "./money";

describe("digitsOnly", () => {
  it("keeps digits and drops everything else", () => {
    expect(digitsOnly("123")).toBe("123");
    expect(digitsOnly("1a2b3")).toBe("123");
    expect(digitsOnly("1.5")).toBe("15");
    expect(digitsOnly("1 2")).toBe("12");
    expect(digitsOnly("abc")).toBe("");
    expect(digitsOnly("")).toBe("");
  });
});

describe("decimalOnly", () => {
  it("passes a plain decimal through", () => {
    expect(decimalOnly("1.50")).toBe("1.50");
    expect(decimalOnly("10")).toBe("10");
    expect(decimalOnly("")).toBe("");
  });

  it("strips letters and a second decimal point", () => {
    expect(decimalOnly("1a.5b0")).toBe("1.50");
    expect(decimalOnly("1.5.0")).toBe("1.5");
  });

  it("reads a comma as the decimal point, the only one on many phone keypads", () => {
    expect(decimalOnly("1,50")).toBe("1.50");
    expect(decimalOnly("1,5.0")).toBe("1.5");
  });

  it("puts a zero before a bare point and keeps a point still waiting for its decimals", () => {
    expect(decimalOnly(".50")).toBe("0.50");
    expect(decimalOnly("12.")).toBe("12.");
  });

  it("can limit the decimals, as money does", () => {
    expect(decimalOnly("17.225")).toBe("17.225");
    expect(moneyOnly("1.239")).toBe("1.23");
    expect(moneyOnly("2,5")).toBe("2.5");
  });
});

describe("parseQty", () => {
  it("reads a whole number of pieces", () => {
    expect(parseQty("12")).toBe(12);
    expect(parseQty("007")).toBe(7);
    expect(parseQty("5abc")).toBe(5);
  });

  it("is zero for anything that is not one", () => {
    expect(parseQty("")).toBe(0);
    expect(parseQty("x")).toBe(0);
    expect(parseQty("0")).toBe(0);
  });

  it("stops at the most a row can hold", () => {
    expect(parseQty("99999999")).toBe(MAX_QTY);
  });
});

describe("parseCents", () => {
  it("turns a typed amount into whole cents, exactly", () => {
    expect(parseCents("150")).toBe(15000);
    expect(parseCents("2.50")).toBe(250);
    expect(parseCents("2,5")).toBe(250);
    // 0.07 × 100 is 7.000000000000001 and 0.29 × 100 is 28.999999999999996 in floats
    expect(parseCents("0.07")).toBe(7);
    expect(parseCents("0.29")).toBe(29);
  });

  it("is zero for nothing, for rubbish and for a point on its own", () => {
    expect(parseCents("")).toBe(0);
    expect(parseCents("abc")).toBe(0);
    expect(parseCents(".")).toBe(0);
  });
});

describe("fieldAmount", () => {
  it("leaves the decimals off a whole amount, and writes the rest in full", () => {
    expect(fieldAmount(10000)).toBe("100");
    expect(fieldAmount(7550)).toBe("75.50");
    expect(fieldAmount(5)).toBe("0.05");
  });
});

describe("plainAmount", () => {
  it("writes cents as a decimal with two places", () => {
    expect(plainAmount(15000)).toBe("150.00");
    expect(plainAmount(250)).toBe("2.50");
    expect(plainAmount(7)).toBe("0.07");
    expect(plainAmount(0)).toBe("0.00");
  });
});
