/** Every change the user can make. Counting also writes the history. */

import { track } from "../analytics/analytics";
import { denomKey, denominations } from "../domain/currency";
import { isEmptyPoint, recordPoint, type CountPoint } from "../domain/history";
import type { Cents } from "../domain/money";
import { safePieces, type OtherItem, type SafeRow } from "../domain/safe";
import { tillPieces, type TillRow } from "../domain/till";
import type { Cashup, SafeCount, Settings } from "../domain/types";
import i18n, { isLanguage } from "../i18n";
import { MAX_FLOAT, cashupStore, configStore, historyStore, settingsStore } from "./stores";

export const generateId = (): string =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const emptySafe = (): SafeCount => ({ rows: {}, others: [], lastUpdated: 0 });

// ── History ───────────────────────────────────────────────────────────────────
// Written when something is counted, and only then: clearing a till or changing its float
// leaves the record of earlier counts alone.

function record(kind: "tills" | "safes", id: string, point: CountPoint): void {
  historyStore.set((history) => {
    const points = history[kind][id] ?? [];
    // Typing a zero into a till that was never counted is not a count.
    if (points.length === 0 && isEmptyPoint(point)) return history;
    const next = recordPoint(points, point);
    return next === points ? history : { ...history, [kind]: { ...history[kind], [id]: next } };
  });
}

function recordTill(tillId: string): void {
  const rows = cashupStore.get().tills[tillId]?.rows;
  record("tills", tillId, {
    timestamp: Date.now(),
    pieces: tillPieces(rows, denominations),
    others: 0,
  });
}

function recordSafe(safeId: string): void {
  const safe = cashupStore.get().safes[safeId];
  record("safes", safeId, {
    timestamp: Date.now(),
    pieces: Object.fromEntries(
      denominations.map((d) => [denomKey(d), safePieces(d, safe?.rows[denomKey(d)])]),
    ),
    others: (safe?.others ?? []).reduce((sum, item) => sum + item.cents, 0),
  });
}

/** A till or safe that is removed takes its history with it: nothing could name it any more. */
function forget(kind: "tills" | "safes", id: string): void {
  historyStore.set((history) => {
    if (!(id in history[kind])) return history;
    const { [id]: _gone, ...rest } = history[kind];
    return { ...history, [kind]: rest };
  });
}

// ── Counting ──────────────────────────────────────────────────────────────────

export function setTillRow(tillId: string, key: string, row: TillRow): void {
  cashupStore.set((prev) => ({
    ...prev,
    tills: {
      ...prev.tills,
      [tillId]: { rows: { ...prev.tills[tillId]?.rows, [key]: row }, lastUpdated: Date.now() },
    },
  }));
  recordTill(tillId);
}

function updateSafe(safeId: string, update: (safe: SafeCount) => Partial<SafeCount>): void {
  cashupStore.set((prev) => {
    const safe = prev.safes[safeId] ?? emptySafe();
    return {
      ...prev,
      safes: { ...prev.safes, [safeId]: { ...safe, ...update(safe), lastUpdated: Date.now() } },
    };
  });
  recordSafe(safeId);
}

export function setSafeRow(safeId: string, key: string, row: SafeRow): void {
  updateSafe(safeId, (safe) => ({ rows: { ...safe.rows, [key]: row } }));
}

export function setSafeOthers(safeId: string, others: OtherItem[]): void {
  updateSafe(safeId, () => ({ others }));
}

/** The float a till is meant to keep. */
export function setFloat(tillId: string, cents: Cents): void {
  if (!Number.isFinite(cents) || cents < 0 || cents > MAX_FLOAT) return;
  cashupStore.set((prev) => ({ ...prev, floats: { ...prev.floats, [tillId]: Math.round(cents) } }));
}

export function clearTill(tillId: string): void {
  track({ name: "count_cleared", params: { kind: "till", scope: "one" } });
  cashupStore.set((prev) => ({
    ...prev,
    tills: { ...prev.tills, [tillId]: { rows: {}, lastUpdated: Date.now() } },
  }));
}

export function clearSafe(safeId: string): void {
  track({ name: "count_cleared", params: { kind: "safe", scope: "one" } });
  cashupStore.set((prev) => ({
    ...prev,
    safes: { ...prev.safes, [safeId]: { ...emptySafe(), lastUpdated: Date.now() } },
  }));
}

/** Clear every till at once: the end of a day's counting. */
export function clearAllTills(): void {
  track({ name: "count_cleared", params: { kind: "till", scope: "all" } });
  const now = Date.now();
  cashupStore.set((prev) => ({
    ...prev,
    tills: Object.fromEntries(
      configStore.get().tills.map((till) => [till.id, { rows: {}, lastUpdated: now }]),
    ),
  }));
}

/** Clear every safe at once. */
export function clearAllSafes(): void {
  track({ name: "count_cleared", params: { kind: "safe", scope: "all" } });
  const now = Date.now();
  cashupStore.set((prev) => ({
    ...prev,
    safes: Object.fromEntries(
      configStore.get().safes.map((safe) => [safe.id, { ...emptySafe(), lastUpdated: now }]),
    ),
  }));
}

// ── Setting up tills and safes ────────────────────────────────────────────────

/** "Till 4", or the next number whose name is still free. */
function nextName(key: "tillName" | "safeName", taken: string[]): string {
  let n = taken.length + 1;
  while (taken.includes(i18n.t(key, { n }))) n++;
  return i18n.t(key, { n });
}

function addItem(kind: "tills" | "safes", nameKey: "tillName" | "safeName"): void {
  configStore.set((config) => ({
    ...config,
    [kind]: [
      ...config[kind],
      {
        id: generateId(),
        name: nextName(
          nameKey,
          config[kind].map((item) => item.name),
        ),
      },
    ],
  }));
}

function renameItem(kind: "tills" | "safes", id: string, name: string): void {
  configStore.set((config) => ({
    ...config,
    [kind]: config[kind].map((item) => (item.id === id ? { ...item, name } : item)),
  }));
}

export function addTill(): void {
  track({ name: "item_added", params: { kind: "till" } });
  addItem("tills", "tillName");
}

export function addSafe(): void {
  track({ name: "item_added", params: { kind: "safe" } });
  addItem("safes", "safeName");
}

export const renameTill = (tillId: string, name: string): void => renameItem("tills", tillId, name);
export const renameSafe = (safeId: string, name: string): void => renameItem("safes", safeId, name);

/** Removes a till and its count. The last till stays: the app needs one. */
export function removeTill(tillId: string): void {
  if (configStore.get().tills.length <= 1) return;
  track({ name: "item_removed", params: { kind: "till" } });
  configStore.set((config) => ({
    ...config,
    tills: config.tills.filter((till) => till.id !== tillId),
  }));
  cashupStore.set((prev): Cashup => {
    const { [tillId]: _till, ...tills } = prev.tills;
    const { [tillId]: _float, ...floats } = prev.floats;
    return { ...prev, tills, floats };
  });
  forget("tills", tillId);
}

/** Removes a safe and its count. The last safe stays: the app needs one. */
export function removeSafe(safeId: string): void {
  if (configStore.get().safes.length <= 1) return;
  track({ name: "item_removed", params: { kind: "safe" } });
  configStore.set((config) => ({
    ...config,
    safes: config.safes.filter((safe) => safe.id !== safeId),
  }));
  cashupStore.set((prev): Cashup => {
    const { [safeId]: _safe, ...safes } = prev.safes;
    return { ...prev, safes };
  });
  forget("safes", safeId);
}

// ── Settings ──────────────────────────────────────────────────────────────────

export function updateSettings(patch: Partial<Settings>): void {
  const onOff = (on: boolean) => (on ? "on" : "off");
  if (patch.language !== undefined) {
    const language =
      patch.language !== null && isLanguage(patch.language) ? patch.language : "auto";
    track({ name: "setting_changed", params: { setting: "language", value: language } });
  }
  if (patch.theme !== undefined) {
    track({ name: "setting_changed", params: { setting: "theme", value: patch.theme } });
  }
  if (patch.accent !== undefined) {
    track({ name: "setting_changed", params: { setting: "accent", value: patch.accent } });
  }
  if (patch.showWeight !== undefined) {
    track({
      name: "setting_changed",
      params: { setting: "show_weight", value: onOff(patch.showWeight) },
    });
  }
  if (patch.autoScroll !== undefined) {
    track({
      name: "setting_changed",
      params: { setting: "auto_scroll", value: onOff(patch.autoScroll) },
    });
  }
  settingsStore.set((settings) => ({ ...settings, ...patch }));
}
