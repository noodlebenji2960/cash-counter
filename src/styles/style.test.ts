import { describe, expect, it } from "vitest";

/**
 * The look is flat and square-cornered throughout. These tests keep it that way: a rounded
 * corner or a drop shadow added anywhere fails here.
 */

const stylesheets = import.meta.glob<string>("../**/*.css", {
  query: "?raw",
  import: "default",
  eager: true,
});
const components = import.meta.glob<string>("../components/*.tsx", {
  query: "?raw",
  import: "default",
  eager: true,
});
const icon = import.meta.glob<string>("../../public/icon.svg", {
  query: "?raw",
  import: "default",
  eager: true,
});

const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

describe("the flat, square look", () => {
  it("finds the stylesheets, components and icon it checks", () => {
    expect(Object.keys(stylesheets).length).toBeGreaterThan(15);
    expect(Object.keys(components).length).toBeGreaterThan(15);
    expect(Object.keys(icon)).toHaveLength(1);
  });

  it.each(Object.entries(stylesheets))("%s rounds no corner", (_file, css) => {
    const radii = [...withoutComments(css).matchAll(/border[a-z-]*-radius\s*:\s*([^;}]+)/g)].map(
      (match) => match[1]!.trim(),
    );
    expect(radii.filter((value) => value !== "0")).toEqual([]);
  });

  it.each(Object.entries(stylesheets))("%s casts no shadow", (_file, css) => {
    // An inset line (the frame of a focused field) is not a shadow anyone would see as one.
    const shadows = [...withoutComments(css).matchAll(/(?:box|text)-shadow\s*:\s*([^;}]+)/g)].map(
      (match) => match[1]!.trim(),
    );
    expect(shadows.filter((value) => !value.startsWith("inset") && value !== "none")).toEqual([]);
  });

  it.each(Object.entries({ ...components, ...icon }))(
    "%s draws no round shape",
    (_file, source) => {
      expect(source).not.toMatch(/<circle|<ellipse|\srx=|\sry=/);
    },
  );
});
