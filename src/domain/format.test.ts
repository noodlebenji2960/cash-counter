import { describe, expect, it } from "vitest";
import { denomKey, denominations, type Denomination } from "./currency";
import {
  currencySymbol,
  decimalSeparator,
  denominationFace,
  denominationLabel,
  formatAxisDate,
  formatAxisMoney,
  formatDateTime,
  formatMoney,
  formatNumber,
} from "./format";

const denom = (cents: number): Denomination => denominations.find((d) => d.cents === cents)!;
// Intl separates the amount and the sign with a no-break space in some locales.
const plain = (text: string) => text.replace(/\s/g, " ");

describe("formatMoney", () => {
  it("writes cents as an amount, the way the locale does", () => {
    expect(formatMoney(123450, "en-GB")).toBe("€1,234.50");
    expect(plain(formatMoney(123450, "es-ES"))).toBe("1234,50 €");
    expect(formatMoney(7, "en-GB")).toBe("€0.07");
  });
});

describe("plain numbers", () => {
  it("groups thousands the way the locale does", () => {
    expect(formatNumber(999999, "en-GB")).toBe("999,999");
    expect(formatNumber(999999, "es-ES")).toBe("999.999");
  });

  it("knows what separates whole from fraction", () => {
    expect(decimalSeparator("en-GB")).toBe(".");
    expect(decimalSeparator("es-ES")).toBe(",");
  });
});

describe("formatAxisMoney", () => {
  it("drops decimals on whole amounts and keeps them otherwise", () => {
    expect(formatAxisMoney(20000, "en-GB", 80000)).toBe("€200");
    expect(formatAxisMoney(25, "en-GB", 100)).toBe("€0.25");
  });

  it("goes compact on an axis that reaches 10,000", () => {
    // "€10K" or "€10k", depending on the locale data the runtime ships
    expect(formatAxisMoney(1_000_000, "en-GB", 2_000_000)).toMatch(/^€10k$/i);
  });
});

describe("dates", () => {
  const timestamp = new Date(2026, 11, 5, 3, 10).getTime();

  it("formats a full date and time", () => {
    expect(formatDateTime(timestamp, "en-GB")).toBe("5 Dec 2026, 03:10");
  });

  it("labels an axis by day, or by time when it spans less than two days", () => {
    expect(formatAxisDate(timestamp, "en-GB", 7 * 24 * 60 * 60 * 1000)).toBe("5 Dec");
    expect(formatAxisDate(timestamp, "en-GB", 60 * 60 * 1000)).toBe("03:10");
  });
});

describe("denominations", () => {
  it("names notes and coins as amounts", () => {
    expect(denominationLabel(denom(5000), "en-GB")).toBe("€50");
    expect(denominationLabel(denom(50), "en-GB")).toBe("€0.50");
    expect(plain(denominationLabel(denom(5), "es-ES"))).toBe("0,05 €");
  });

  it("prints a short face on each piece", () => {
    expect(denominationFace(denom(20000), "en-GB")).toBe("200");
    expect(denominationFace(denom(200), "en-GB")).toBe("2€");
    expect(denominationFace(denom(20), "en-GB")).toBe("20c");
    expect(denominationFace(denom(1), "en-GB")).toBe("1c");
  });

  it("takes the currency sign from Intl", () => {
    expect(currencySymbol("en-GB")).toBe("€");
  });

  it("gives every denomination a different label and face", () => {
    const labels = denominations.map((d) => denominationLabel(d, "en-GB"));
    const faces = denominations.map((d) => denominationFace(d, "en-GB"));
    expect(new Set(labels).size).toBe(denominations.length);
    expect(new Set(faces).size).toBe(denominations.length);
  });

  it("lists denominations from highest to lowest, each filed under its own key", () => {
    const values = denominations.map((d) => d.cents);
    expect(values).toEqual([...values].sort((a, b) => b - a));
    expect(new Set(denominations.map(denomKey)).size).toBe(denominations.length);
    expect(denomKey(denom(50))).toBe("50");
  });
});
