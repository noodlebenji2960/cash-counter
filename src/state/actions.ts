/** Every change the user can make. Counting also writes the history. */

import { track } from "../analytics/analytics";
import { denominations } from "../domain/currency";
import { recordPoint, sameCents, samePieces } from "../domain/history";
import type { Cents, Pieces } from "../domain/money";
import { safeTotals, type OtherItem, type SafeRow } from "../domain/safe";
import { tillPieces, type TillRow } from "../domain/till";
import type { Cashup, SafeCount, Settings } from "../domain/types";
import i18n, { isLanguage } from "../i18n";
import { MAX_FLOAT, cashupStore, configStore, historyStore, settingsStore } from "./stores";

export const generateId = (): string =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const emptySafe = (): SafeCount => ({ rows: {}, others: [], lastUpdated: 0 });

// ── History ───────────────────────────────────────────────────────────────────
// Written when something is counted, and only then: clearing or removing a till, or changing
// its float, leaves the record of earlier counts alone.

function recordTills(): void {
  const { tills } = cashupStore.get();
  const pieces: Pieces = {};
  for (const { id } of configStore.get().tills) {
    for (const [key, qty] of Object.entries(tillPieces(tills[id]?.rows, denominations))) {
      pieces[key] = (pieces[key] ?? 0) + qty;
    }
  }
  const counted = Object.values(pieces).some((qty) => qty > 0);
  historyStore.set((history) => {
    // Typing a zero into tills that were never counted is not a count.
    if (history.tills.length === 0 && !counted) return history;
    const points = recordPoint(history.tills, { timestamp: Date.now(), pieces }, samePieces);
    return points === history.tills ? history : { ...history, tills: points };
  });
}

function recordSafes(): void {
  const { safes } = cashupStore.get();
  const cents = configStore
    .get()
    .safes.reduce(
      (sum, { id }) =>
        sum + safeTotals(safes[id]?.rows, safes[id]?.others, denominations).grandTotal,
      0,
    );
  historyStore.set((history) => {
    if (history.safes.length === 0 && cents === 0) return history;
    const points = recordPoint(history.safes, { timestamp: Date.now(), cents }, sameCents);
    return points === history.safes ? history : { ...history, safes: points };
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
  recordTills();
}

function updateSafe(safeId: string, update: (safe: SafeCount) => Partial<SafeCount>): void {
  cashupStore.set((prev) => {
    const safe = prev.safes[safeId] ?? emptySafe();
    return {
      ...prev,
      safes: { ...prev.safes, [safeId]: { ...safe, ...update(safe), lastUpdated: Date.now() } },
    };
  });
  recordSafes();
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
  track({ name: "count_cleared", params: { kind: "till" } });
  cashupStore.set((prev) => ({
    ...prev,
    tills: { ...prev.tills, [tillId]: { rows: {}, lastUpdated: Date.now() } },
  }));
}

export function clearSafe(safeId: string): void {
  track({ name: "count_cleared", params: { kind: "safe" } });
  cashupStore.set((prev) => ({
    ...prev,
    safes: { ...prev.safes, [safeId]: { ...emptySafe(), lastUpdated: Date.now() } },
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
