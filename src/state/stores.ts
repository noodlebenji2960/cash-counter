/**
 * Everything the app remembers, one localStorage key each. Each parser repairs or replaces
 * whatever it is given, so a damaged or outdated entry falls back to something usable.
 */

import i18n from "../i18n";
import type {
  CashupStates,
  Config,
  HistoryEntry,
  OtherEntry,
  Safe,
  SafeEntry,
  SafeInputs,
  Settings,
  ThemePreference,
  Till,
  TillEntry,
  TillInputs,
} from "../domain/types";
import { createPersistentStore } from "./persistentStore";

/** Pages sites of one account share an origin, so the keys carry the app's name. */
export const STORAGE_PREFIX = "cash-counter:";

export const DEFAULT_FLOAT = 100;
const THEMES: ThemePreference[] = ["system", "light", "dark"];

// ── Helpers ───────────────────────────────────────────────────────────────────

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : typeof value === "number" ? String(value) : fallback;

const finite = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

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
    tills: [1, 2, 3].map((n) => ({
      id: `till-${n}`,
      name: i18n.t("tillName", { n }),
      defaultFloat: DEFAULT_FLOAT,
    })),
    safes: [{ id: "safe-1", name: i18n.t("defaultSafeName") }],
  };
}

function parseTill(raw: unknown): Till | undefined {
  if (!isRecord(raw) || typeof raw.id !== "string" || raw.id === "") return undefined;
  return {
    id: raw.id,
    name: text(raw.name),
    defaultFloat: Math.max(0, finite(raw.defaultFloat, DEFAULT_FLOAT)),
  };
}

function parseSafe(raw: unknown): Safe | undefined {
  if (!isRecord(raw) || typeof raw.id !== "string" || raw.id === "") return undefined;
  return { id: raw.id, name: text(raw.name) };
}

export function parseConfig(raw: unknown): Config {
  if (!isRecord(raw) || !Array.isArray(raw.tills) || !Array.isArray(raw.safes)) {
    return defaultConfig();
  }
  const tills = raw.tills.map(parseTill).filter((till) => till !== undefined);
  const safes = raw.safes.map(parseSafe).filter((safe) => safe !== undefined);
  // The app always keeps at least one of each.
  const fallback = defaultConfig();
  return {
    tills: tills.length > 0 ? tills : fallback.tills,
    safes: safes.length > 0 ? safes : fallback.safes,
  };
}

// ── Cashup: what has been counted ─────────────────────────────────────────────

function parseTillInputs(raw: unknown): TillInputs {
  return mapRecord(raw, (entry) => {
    if (!isRecord(entry)) return undefined;
    return {
      qty: text(entry.qty, "0"),
      total: text(entry.total, "0"),
      ...(entry.weight !== undefined ? { weight: text(entry.weight) } : {}),
    };
  });
}

function parseSafeInputs(raw: unknown): SafeInputs {
  return mapRecord(raw, (entry) => {
    if (!isRecord(entry)) return undefined;
    return { rolls: text(entry.rolls), loose: text(entry.loose) };
  });
}

function parseOthers(raw: unknown): OtherEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry, index) =>
    isRecord(entry)
      ? [{ id: text(entry.id, `other-${index}`), name: text(entry.name), value: text(entry.value) }]
      : [],
  );
}

function parseTillEntry(raw: unknown): TillEntry | undefined {
  if (!isRecord(raw)) return undefined;
  return { inputs: parseTillInputs(raw.inputs), lastUpdated: finite(raw.lastUpdated, 0) };
}

function parseSafeEntry(raw: unknown): SafeEntry | undefined {
  if (!isRecord(raw)) return undefined;
  return {
    inputs: parseSafeInputs(raw.inputs),
    others: parseOthers(raw.others),
    lastUpdated: finite(raw.lastUpdated, 0),
  };
}

export function parseCashup(raw: unknown): CashupStates {
  const source = isRecord(raw) ? raw : {};
  return {
    tills: mapRecord(source.tills, parseTillEntry),
    safes: mapRecord(source.safes, parseSafeEntry),
    floatAmounts: mapRecord(source.floatAmounts, (amount) =>
      typeof amount === "number" && Number.isFinite(amount) && amount >= 0 ? amount : undefined,
    ),
  };
}

// ── History and settings ──────────────────────────────────────────────────────

export function parseHistory(raw: unknown): HistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .flatMap((entry) =>
      isRecord(entry) && typeof entry.timestamp === "number" && Number.isFinite(entry.timestamp)
        ? [{ timestamp: entry.timestamp, cashupStates: parseCashup(entry.cashupStates) }]
        : [],
    )
    .sort((a, b) => a.timestamp - b.timestamp);
}

export function parseSettings(raw: unknown): Settings {
  const source = isRecord(raw) ? raw : {};
  return {
    showWeight: source.showWeight === true,
    autoScroll: source.autoScroll === true,
    theme: THEMES.find((theme) => theme === source.theme) ?? "system",
    language: typeof source.language === "string" ? source.language : null,
    analytics: typeof source.analytics === "boolean" ? source.analytics : null,
  };
}

// ── The stores ────────────────────────────────────────────────────────────────

export const configStore = createPersistentStore(`${STORAGE_PREFIX}config`, parseConfig);
export const cashupStore = createPersistentStore(`${STORAGE_PREFIX}cashup`, parseCashup);
export const historyStore = createPersistentStore(`${STORAGE_PREFIX}history`, parseHistory);
export const settingsStore = createPersistentStore(`${STORAGE_PREFIX}settings`, parseSettings);

/** Re-read everything from storage (after a test or another tab changed it). */
export function reloadStores(): void {
  for (const store of [configStore, cashupStore, historyStore, settingsStore]) store.invalidate();
}
