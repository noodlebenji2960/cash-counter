/**
 * Everything the app remembers, one localStorage key each. Each parser repairs or replaces
 * whatever it is given, so a damaged or outdated entry falls back to something usable.
 */

import { EMPTY_HISTORY, type CountPoint, type History } from "../domain/history";
import { MAX_QTY, type Cents } from "../domain/money";
import type { OtherItem, SafeRows } from "../domain/safe";
import type { TillRows } from "../domain/till";
import type {
  Cashup,
  Config,
  Item,
  SafeCount,
  Settings,
  ThemePreference,
  TillCount,
} from "../domain/types";
import i18n from "../i18n";
import { DEFAULT_ACCENT, isAccent } from "../styles/accents";
import { migrateStorage } from "./migrate";
import { createPersistentStore } from "./persistentStore";
import { storageKey } from "./storageKeys";

/** The float of a till until the user sets another: 100.00. */
export const DEFAULT_FLOAT: Cents = 100_00;
/** A float above this is a typing accident. */
export const MAX_FLOAT: Cents = 99_999_00;
/** No single line in a safe is worth more than this. */
const MAX_CENTS: Cents = 999_999_999_99;
const THEMES: ThemePreference[] = ["system", "light", "dark"];

// ── Helpers ───────────────────────────────────────────────────────────────────

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : typeof value === "number" ? String(value) : fallback;

const finite = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

/** A whole number from 0 to `max`; anything else is 0. */
const whole = (value: unknown, max: number): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.min(Math.floor(value), max)
    : 0;

const timestamp = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

function mapRecord<T>(value: unknown, parse: (entry: unknown) => T | undefined): Record<string, T> {
  const result: Record<string, T> = {};
  if (!isRecord(value)) return result;
  for (const [key, entry] of Object.entries(value)) {
    const parsed = parse(entry);
    if (parsed !== undefined) result[key] = parsed;
  }
  return result;
}

// ── Config: which tills and safes exist ───────────────────────────────────────

/**
 * First-run setup. The ids are fixed so that counts made before the setup is first saved
 * still belong to the same tills after a reload.
 */
export function defaultConfig(): Config {
  return {
    tills: [1, 2, 3].map((n) => ({ id: `till-${n}`, name: i18n.t("tillName", { n }) })),
    safes: [{ id: "safe-1", name: i18n.t("safeName", { n: 1 }) }],
  };
}

function parseItem(raw: unknown): Item | undefined {
  if (!isRecord(raw) || typeof raw.id !== "string" || raw.id === "") return undefined;
  return { id: raw.id, name: text(raw.name) };
}

export function parseConfig(raw: unknown): Config {
  if (!isRecord(raw) || !Array.isArray(raw.tills) || !Array.isArray(raw.safes)) {
    return defaultConfig();
  }
  const tills = raw.tills.map(parseItem).filter((till) => till !== undefined);
  const safes = raw.safes.map(parseItem).filter((safe) => safe !== undefined);
  // The app always keeps at least one of each.
  const fallback = defaultConfig();
  return {
    tills: tills.length > 0 ? tills : fallback.tills,
    safes: safes.length > 0 ? safes : fallback.safes,
  };
}

// ── Cashup: what has been counted ─────────────────────────────────────────────

function parseTillRows(raw: unknown): TillRows {
  return mapRecord(raw, (row) => {
    if (!isRecord(row)) return undefined;
    return {
      qty: whole(row.qty, MAX_QTY),
      ...(typeof row.typedTotal === "string" ? { typedTotal: row.typedTotal } : {}),
      ...(typeof row.typedWeight === "string" ? { typedWeight: row.typedWeight } : {}),
    };
  });
}

function parseSafeRows(raw: unknown): SafeRows {
  return mapRecord(raw, (row) => {
    if (!isRecord(row)) return undefined;
    return { rolls: whole(row.rolls, MAX_QTY), loose: whole(row.loose, MAX_QTY) };
  });
}

function parseOthers(raw: unknown): OtherItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item, index) =>
    isRecord(item)
      ? [
          {
            id: text(item.id, `other-${index}`),
            name: text(item.name),
            cents: whole(item.cents, MAX_CENTS),
          },
        ]
      : [],
  );
}

function parseTillCount(raw: unknown): TillCount | undefined {
  if (!isRecord(raw)) return undefined;
  return { rows: parseTillRows(raw.rows), lastUpdated: finite(raw.lastUpdated, 0) };
}

function parseSafeCount(raw: unknown): SafeCount | undefined {
  if (!isRecord(raw)) return undefined;
  return {
    rows: parseSafeRows(raw.rows),
    others: parseOthers(raw.others),
    lastUpdated: finite(raw.lastUpdated, 0),
  };
}

export function parseCashup(raw: unknown): Cashup {
  const source = isRecord(raw) ? raw : {};
  return {
    tills: mapRecord(source.tills, parseTillCount),
    safes: mapRecord(source.safes, parseSafeCount),
    floats: mapRecord(source.floats, (cents) =>
      typeof cents === "number" && Number.isFinite(cents) && cents >= 0
        ? Math.min(Math.round(cents), MAX_FLOAT)
        : undefined,
    ),
  };
}

// ── History and settings ──────────────────────────────────────────────────────

function parsePoints<T extends { timestamp: number }>(
  raw: unknown,
  parse: (point: Record<string, unknown>, at: number) => T,
): T[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .flatMap((point) => {
      const at = isRecord(point) ? timestamp(point.timestamp) : undefined;
      return isRecord(point) && at !== undefined ? [parse(point, at)] : [];
    })
    .sort((a, b) => a.timestamp - b.timestamp);
}

export function parseHistory(raw: unknown): History {
  if (!isRecord(raw)) return EMPTY_HISTORY;
  const lines = (value: unknown) =>
    mapRecord(value, (points) =>
      Array.isArray(points)
        ? parsePoints<CountPoint>(points, (point, at) => ({
            timestamp: at,
            pieces: mapRecord(point.pieces, (qty) => whole(qty, Number.MAX_SAFE_INTEGER)),
            others: whole(point.others, Number.MAX_SAFE_INTEGER),
          }))
        : undefined,
    );
  return { tills: lines(raw.tills), safes: lines(raw.safes) };
}

export function parseSettings(raw: unknown): Settings {
  const source = isRecord(raw) ? raw : {};
  return {
    showWeight: source.showWeight === true,
    autoScroll: source.autoScroll === true,
    theme: THEMES.find((theme) => theme === source.theme) ?? "system",
    accent: isAccent(source.accent) ? source.accent : DEFAULT_ACCENT,
    language: typeof source.language === "string" ? source.language : null,
    analytics: typeof source.analytics === "boolean" ? source.analytics : null,
    installPutOffAt:
      typeof source.installPutOffAt === "number" && Number.isFinite(source.installPutOffAt)
        ? source.installPutOffAt
        : null,
  };
}

// ── The stores ────────────────────────────────────────────────────────────────

// Before anything is read: bring over what an earlier version of the app stored.
if (typeof localStorage !== "undefined") migrateStorage(localStorage);

export const configStore = createPersistentStore(storageKey("config"), parseConfig);
export const cashupStore = createPersistentStore(storageKey("cashup"), parseCashup);
export const historyStore = createPersistentStore(storageKey("history"), parseHistory);
export const settingsStore = createPersistentStore(storageKey("settings"), parseSettings);

// Until the user changes the tills or safes, their names are the app's own and follow its
// language: read them again when it changes.
i18n.on("languageChanged", () => configStore.invalidate());

/** Re-read everything from storage (after a test or another tab changed it). */
export function reloadStores(): void {
  for (const store of [configStore, cashupStore, historyStore, settingsStore]) store.invalidate();
}
