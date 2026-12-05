import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * The look is flat and square-cornered throughout. These tests keep it that way: a rounded
 * corner or a drop shadow in any stylesheet, or a round shape in anything the app draws
 * itself (the notes and coins, the chart, the "more" squares, the app icon), fails here.
 *
 * The icons come from an icon set and are not redrawn; base.css gives their lines square
 * ends and mitred corners and their rectangles square corners, which is checked here too.
 * What stays round in them is what is round in life: coins, a gear's hub, a weight's ring.
 *
 * The files are read from disk. Imported through the test runner a stylesheet arrives
 * empty, and a test of an empty file passes whatever the file says.
 */

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Every file under a folder with one of the given endings, with its text. */
function read(folder: string, ...endings: string[]): Record<string, string> {
  const found: Record<string, string> = {};
  for (const entry of readdirSync(join(root, folder), { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !endings.some((ending) => entry.name.endsWith(ending))) continue;
    const path = join(entry.parentPath, entry.name);
    found[relative(root, path)] = readFileSync(path, "utf8");
  }
  return found;
}

const stylesheets = read("src", ".css");
const drawings = {
  ...Object.fromEntries(
    Object.entries(read("src/components", ".tsx")).filter(([file]) => !file.includes(".test.")),
  ),
  ...read("public", ".svg"),
};

const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const base = withoutComments(stylesheets[join("src", "styles", "base.css")] ?? "");

describe("the flat, square look", () => {
  it("finds the stylesheets and drawings it checks, with something in each", () => {
    expect(Object.keys(stylesheets).length).toBeGreaterThan(15);
    expect(Object.keys(drawings).length).toBeGreaterThan(20);
    expect(Object.keys(drawings)).toContain(join("public", "icon.svg"));
    for (const [file, text] of Object.entries({ ...stylesheets, ...drawings })) {
      expect(text.trim().length, file).toBeGreaterThan(0);
    }
  });

  it("can tell a round corner from a square one", () => {
    // The checks below, pointed at styles that break the rules: they have to notice.
    expect(roundedCorners(".a { border-radius: 4px } .b { border-top-left-radius: 50% }")).toEqual([
      "4px",
      "50%",
    ]);
    expect(roundedCorners(".a { border-radius: 0 } /* border-radius: 8px */")).toEqual([]);
    expect(shadows(".a { box-shadow: 0 2px 4px #000 } .b { text-shadow: 1px 1px red }")).toEqual([
      "0 2px 4px #000",
      "1px 1px red",
    ]);
    expect(shadows(".a { box-shadow: inset 0 0 0 2px green } .b { box-shadow: none }")).toEqual([]);
  });

  it.each(Object.entries(stylesheets))("%s rounds no corner", (_file, css) => {
    expect(roundedCorners(css)).toEqual([]);
  });

  it.each(Object.entries(stylesheets))("%s casts no shadow", (_file, css) => {
    expect(shadows(css)).toEqual([]);
  });

  it.each(Object.entries(drawings))("%s draws no round shape", (_file, source) => {
    expect(source).not.toMatch(/<circle|<ellipse|\srx=|\sry=/);
  });

  it("squares off the form controls that phones would round", () => {
    const rule = /button,\s*input,\s*select\s*{([^}]*)}/.exec(base)?.[1] ?? "";
    expect(rule).toMatch(/border-radius:\s*0/);
    expect(/\.input\s*{([^}]*)}/.exec(base)?.[1]).toMatch(/appearance:\s*none/);
  });

  it("draws the icon set's lines with square ends and sharp corners", () => {
    const rule = /\.lucide\s*{([^}]*)}/.exec(base)?.[1] ?? "";
    expect(rule).toMatch(/stroke-linecap:\s*square/);
    expect(rule).toMatch(/stroke-linejoin:\s*miter/);
    const rectangles = /\.lucide rect\s*{([^}]*)}/.exec(base)?.[1] ?? "";
    expect(rectangles).toMatch(/\brx:\s*0/);
    expect(rectangles).toMatch(/\bry:\s*0/);
  });

  it("uses no time or type weight that is not a token", () => {
    // Durations and font weights live in tokens.css, so the app moves and reads as one
    // thing. The dimmed page behind a sheet is the exception: older Safari gives ::backdrop
    // no access to tokens (see Dialog.css).
    for (const [file, css] of Object.entries(stylesheets)) {
      if (file.endsWith("tokens.css")) continue;
      // A font face says which weight its file is: that is not the app choosing one.
      const rules = withoutComments(css)
        .replace(/[^{}]*::backdrop\s*{[^}]*}/g, "")
        .replace(/@font-face\s*{[^}]*}/g, "");
      const literals = [
        ...rules.matchAll(/(?:animation|transition)[a-z-]*\s*:[^;}]*?\b(\d+(?:\.\d+)?m?s)\b/g),
        ...rules.matchAll(/font-weight\s*:\s*(\d+)/g),
      ]
        .map((match) => match[1])
        // Switching motion off for those who ask, and "no delay", are said with a literal.
        .filter((value) => value !== "0.01ms" && value !== "0s");
      expect(literals, file).toEqual([]);
    }
  });
});

/** Every corner radius a stylesheet sets, other than none. */
function roundedCorners(css: string): string[] {
  return [...withoutComments(css).matchAll(/border[a-z-]*-radius\s*:\s*([^;}]+)/g)]
    .map((match) => match[1]!.trim())
    .filter((value) => value !== "0");
}

/**
 * Every shadow a stylesheet casts. A line drawn inside an element's own edge (the frame of
 * a focused field) is not a shadow anyone would see as one.
 */
function shadows(css: string): string[] {
  return [...withoutComments(css).matchAll(/(?:box|text)-shadow\s*:\s*([^;}]+)/g)]
    .map((match) => match[1]!.trim())
    .filter((value) => !value.startsWith("inset") && value !== "none");
}
