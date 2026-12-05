/**
 * Locale-aware text for amounts, dates and denominations, all derived from Intl. Amounts
 * arrive in cents; this is the one place that turns them into currency units.
 */

import { CURRENCY_CODE, type Denomination } from "./currency";
import type { Cents } from "./money";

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
export function formatMoney(cents: Cents, locale: string): string {
  return numberFormat(locale, { style: "currency", currency: CURRENCY_CODE }).format(cents / 100);
}

/** For chart axes: whole amounts without decimals, compact from 10,000 up ("€10K"). */
export function formatAxisMoney(cents: Cents, locale: string, axisMax: Cents): string {
  const whole = cents % 100 === 0;
  return numberFormat(locale, {
    style: "currency",
    currency: CURRENCY_CODE,
    notation: axisMax >= 1_000_000 ? "compact" : "standard",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(cents / 100);
}

/** A plain number the way the locale writes it: "999,999" / "999.999". */
export function formatNumber(value: number, locale: string): string {
  return numberFormat(locale, {}).format(value);
}

/** The character between whole and fraction in this locale: "." or ",". */
export function decimalSeparator(locale: string): string {
  const parts = numberFormat(locale, { minimumFractionDigits: 1 }).formatToParts(1.5);
  return parts.find((part) => part.type === "decimal")?.value ?? ".";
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
  const whole = d.cents % 100 === 0;
  return numberFormat(locale, {
    style: "currency",
    currency: CURRENCY_CODE,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(d.cents / 100);
}

/** The short text printed on the picture of a piece: "50" on a note, "2€" and "50c" on coins. */
export function denominationFace(d: Denomination, locale: string): string {
  if (d.kind === "note") return String(d.cents / 100);
  if (d.cents >= 100) return `${d.cents / 100}${currencySymbol(locale)}`;
  return `${d.cents}c`;
}
