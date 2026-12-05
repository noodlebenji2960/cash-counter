/** Locale-aware text for amounts, dates and denominations, all derived from Intl. */

import { CURRENCY_CODE, type Denomination } from "./currency";

// Building an Intl formatter is slow compared with using one, and a count re-renders often.
const numberFormats = new Map<string, Intl.NumberFormat>();
const dateFormats = new Map<string, Intl.DateTimeFormat>();

function numberFormat(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = locale + JSON.stringify(options);
  let format = numberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(locale, options);
    numberFormats.set(key, format);
  }
  return format;
}

function dateFormat(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = locale + JSON.stringify(options);
  let format = dateFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, options);
    dateFormats.set(key, format);
  }
  return format;
}

/** "€1,234.50" / "1.234,50 €" */
export function formatMoney(amount: number, locale: string): string {
  return numberFormat(locale, { style: "currency", currency: CURRENCY_CODE }).format(amount);
}

/** For chart axes: whole amounts without decimals, compact from 10,000 up ("€10K"). */
export function formatAxisMoney(amount: number, locale: string, axisMax: number): string {
  const whole = Number.isInteger(amount);
  return numberFormat(locale, {
    style: "currency",
    currency: CURRENCY_CODE,
    notation: axisMax >= 10_000 ? "compact" : "standard",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(amount);
}

/** "5 Dec 2026, 03:10" */
export function formatDateTime(timestamp: number, locale: string): string {
  return dateFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(timestamp);
}

/** For chart axes: "5 Dec", or "03:10" when the whole axis fits in two days. */
export function formatAxisDate(timestamp: number, locale: string, spanMs: number): string {
  const options: Intl.DateTimeFormatOptions =
    spanMs < 2 * 24 * 60 * 60 * 1000
      ? { hour: "2-digit", minute: "2-digit" }
      : { day: "numeric", month: "short" };
  return dateFormat(locale, options).format(timestamp);
}

/** The currency's own sign in this locale ("€"). */
export function currencySymbol(locale: string): string {
  const parts = numberFormat(locale, { style: "currency", currency: CURRENCY_CODE }).formatToParts(
    0,
  );
  return parts.find((part) => part.type === "currency")?.value ?? CURRENCY_CODE;
}

/** Full name of a denomination for labels and screen readers: "€50", "€0.50". */
export function denominationLabel(d: Denomination, locale: string): string {
  const whole = Number.isInteger(d.value);
  return numberFormat(locale, {
    style: "currency",
    currency: CURRENCY_CODE,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(d.value);
}

/** The short text printed on the picture of a piece: "50" on a note, "2€" and "50c" on coins. */
export function denominationFace(d: Denomination, locale: string): string {
  if (d.kind === "note") return String(d.value);
  if (d.value >= 1) return `${d.value}${currencySymbol(locale)}`;
  return `${Math.round(d.value * 100)}c`;
}
