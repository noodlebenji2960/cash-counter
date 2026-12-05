/**
 * The accent colours the app can wear: the Windows Phone accent palette, each fitted so
 * that white text on it stays readable (4.5:1) and it stands out on a black page and on the
 * dark panels (3:1). The light page is then taken care of as well.
 *
 * Colours that only fit by turning into a muddy olive or mustard (lime, amber, yellow) are
 * left out.
 */

export const ACCENTS = {
  emerald: "#008a00",
  green: "#60a917",
  teal: "#00aba9",
  cyan: "#1ba1e2",
  cobalt: "#0050ef",
  indigo: "#6a00ff",
  violet: "#aa00ff",
  pink: "#f472d0",
  magenta: "#d80073",
  crimson: "#a20025",
  red: "#e51400",
  orange: "#fa6800",
  brown: "#825a2c",
  olive: "#6d8764",
  steel: "#647687",
  mauve: "#76608a",
  taupe: "#87794e",
} as const;

export type AccentId = keyof typeof ACCENTS;
export const ACCENT_IDS = Object.keys(ACCENTS) as AccentId[];
export const DEFAULT_ACCENT: AccentId = "emerald";

export const isAccent = (id: unknown): id is AccentId =>
  typeof id === "string" && ACCENT_IDS.some((accent) => accent === id);

type Rgb = [number, number, number];

const parse = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const toHex = (rgb: Rgb): string => `#${rgb.map((c) => c.toString(16).padStart(2, "0")).join("")}`;

/** Relative luminance, as WCAG defines it. */
export function luminance(hex: string): number {
  const [r, g, b] = parse(hex).map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colours. */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** Readable under white text (4.5:1 needs at most this). */
const MOST = 0.183;
/** Visible on the dark panel #1f1f1f (3:1 needs at least this). */
const LEAST = 0.145;

const mix = (rgb: Rgb, to: number, t: number): Rgb =>
  rgb.map((c) => Math.round(c + (to - c) * t)) as Rgb;

/**
 * The colour moved straight toward black (if too light) or white (if too dark) just far
 * enough to land in the readable band; a colour already in it is left as it is.
 */
export function fitAccent(hex: string): string {
  const rgb = parse(hex);
  const start = luminance(hex);
  if (start >= LEAST && start <= MOST) return hex.toLowerCase();

  const tooLight = start > MOST;
  let low = 0;
  let high = 1;
  for (let step = 0; step < 30; step++) {
    const t = (low + high) / 2;
    const l = luminance(toHex(mix(rgb, tooLight ? 0 : 255, t)));
    if (tooLight ? l > MOST : l < LEAST) low = t;
    else high = t;
  }
  return toHex(mix(rgb, tooLight ? 0 : 255, high));
}

/** The colour an accent is actually drawn in. */
export const accentColour = (id: AccentId): string => fitAccent(ACCENTS[id]);
