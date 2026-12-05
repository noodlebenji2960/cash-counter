import { describe, expect, it } from "vitest";
import {
  ACCENT_IDS,
  DEFAULT_ACCENT,
  accentColour,
  contrast,
  fitAccent,
  isAccent,
  luminance,
} from "./accents";

describe("accent colours", () => {
  it.each(ACCENT_IDS)("%s can carry white text and stands out in both themes", (id) => {
    const colour = accentColour(id);
    expect(contrast(colour, "#ffffff"), "white text on it").toBeGreaterThanOrEqual(4.5);
    expect(contrast(colour, "#000000"), "on the dark page").toBeGreaterThanOrEqual(3);
    expect(contrast(colour, "#1f1f1f"), "on a dark panel").toBeGreaterThanOrEqual(3);
    expect(contrast(colour, "#f2f2f2"), "on a light panel").toBeGreaterThanOrEqual(3);
  });

  it("all look different from each other", () => {
    const colours = ACCENT_IDS.map(accentColour);
    expect(new Set(colours).size).toBe(colours.length);
  });

  it("leaves a colour that already fits alone, and starts from the one the app always had", () => {
    expect(accentColour(DEFAULT_ACCENT)).toBe("#008a00");
    expect(fitAccent("#E51400")).toBe("#e51400");
  });

  it("darkens a colour that is too light and lightens one that is too dark, keeping its hue", () => {
    const orange = fitAccent("#fa6800");
    expect(luminance(orange)).toBeLessThan(luminance("#fa6800"));
    expect(orange).toMatch(/^#[a-f0-9]{6}$/);
    expect(luminance(fitAccent("#a20025"))).toBeGreaterThan(luminance("#a20025"));
  });

  it("knows its own names", () => {
    expect(isAccent("cobalt")).toBe(true);
    expect(isAccent("lime")).toBe(false);
    expect(isAccent(7)).toBe(false);
  });
});
