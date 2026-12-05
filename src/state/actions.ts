/** Every change the user can make. Changes to counts also update the history. */

import { track } from "../analytics/analytics";
import { denominations } from "../domain/currency";
import { recordSnapshot } from "../domain/history";
import type {
  CashupStates,
  OtherEntry,
  SafeEntry,
  SafeInput,
  Settings,
  TillInput,
  TillInputs,
} from "../domain/types";
import i18n from "../i18n";
import { DEFAULT_FLOAT, cashupStore, configStore, historyStore, settingsStore } from "./stores";

export const generateId = (): string =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** A till with nothing counted: every denomination present and at zero. */
export const createDefaultInputs = (): TillInputs =>
  Object.fromEntries(
    denominations.map((d) => [
      d.value,
      { qty: "0", total: "0", ...(d.weight ? { weight: "" } : {}) },
    ]),
  );

const emptySafe = (): SafeEntry => ({ inputs: {}, others: [], lastUpdated: 0 });

function updateCashup(update: (prev: CashupStates) => CashupStates): void {
  cashupStore.set(update);
  const next = cashupStore.get();
  historyStore.set((history) => recordSnapshot(history, next, Date.now()));
}

// ── Counting ──────────────────────────────────────────────────────────────────

export function setTillInput(tillId: string, denomValue: number, value: TillInput): void {
  updateCashup((prev) => ({
    ...prev,
    tills: {
      ...prev.tills,
      [tillId]: {
        inputs: { ...prev.tills[tillId]?.inputs, [denomValue]: value },
        lastUpdated: Date.now(),
      },
    },
  }));
}

export function setSafeInput(safeId: string, denomValue: number, value: SafeInput): void {
  updateCashup((prev) => {
    const safe = prev.safes[safeId] ?? emptySafe();
    return {
      ...prev,
      safes: {
        ...prev.safes,
        [safeId]: {
          ...safe,
          inputs: { ...safe.inputs, [denomValue]: value },
          lastUpdated: Date.now(),
        },
      },
    };
  });
}

export function setSafeOthers(safeId: string, others: OtherEntry[]): void {
  updateCashup((prev) => ({
    ...prev,
    safes: {
      ...prev.safes,
      [safeId]: { ...(prev.safes[safeId] ?? emptySafe()), others, lastUpdated: Date.now() },
    },
  }));
}

export function setFloatAmount(tillId: string, amount: number): void {
  updateCashup((prev) => ({
    ...prev,
    floatAmounts: { ...prev.floatAmounts, [tillId]: amount },
  }));
}

export function clearTill(tillId: string): void {
  track({ name: "count_cleared", params: { kind: "till" } });
  updateCashup((prev) => ({
    ...prev,
    tills: {
      ...prev.tills,
      [tillId]: { inputs: createDefaultInputs(), lastUpdated: Date.now() },
    },
  }));
}

export function clearSafe(safeId: string): void {
  track({ name: "count_cleared", params: { kind: "safe" } });
  updateCashup((prev) => ({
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

export function addTill(): void {
  track({ name: "item_added", params: { kind: "till" } });
  configStore.set((config) => ({
    ...config,
    tills: [
      ...config.tills,
      {
        id: generateId(),
        name: nextName(
          "tillName",
          config.tills.map((till) => till.name),
        ),
        defaultFloat: DEFAULT_FLOAT,
      },
    ],
  }));
}

export function addSafe(): void {
  track({ name: "item_added", params: { kind: "safe" } });
  configStore.set((config) => ({
    ...config,
    safes: [
      ...config.safes,
      {
        id: generateId(),
        name: nextName(
          "safeName",
          config.safes.map((safe) => safe.name),
        ),
      },
    ],
  }));
}

export function renameTill(tillId: string, name: string): void {
  configStore.set((config) => ({
    ...config,
    tills: config.tills.map((till) => (till.id === tillId ? { ...till, name } : till)),
  }));
}

export function renameSafe(safeId: string, name: string): void {
  configStore.set((config) => ({
    ...config,
    safes: config.safes.map((safe) => (safe.id === safeId ? { ...safe, name } : safe)),
  }));
}

/** Removes a till and its count. The last till stays: the app needs one. */
export function removeTill(tillId: string): void {
  if (configStore.get().tills.length <= 1) return;
  track({ name: "item_removed", params: { kind: "till" } });
  configStore.set((config) => ({
    ...config,
    tills: config.tills.filter((till) => till.id !== tillId),
  }));
  updateCashup((prev) => {
    const { [tillId]: _till, ...tills } = prev.tills;
    const { [tillId]: _float, ...floatAmounts } = prev.floatAmounts;
    return { ...prev, tills, floatAmounts };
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
  updateCashup((prev) => {
    const { [safeId]: _safe, ...safes } = prev.safes;
    return { ...prev, safes };
  });
}

// ── Settings ──────────────────────────────────────────────────────────────────

export function updateSettings(patch: Partial<Settings>): void {
  const onOff = (on: boolean) => (on ? "on" : "off");
  if (patch.language !== undefined) {
    track({
      name: "setting_changed",
      params: { setting: "language", value: patch.language ?? "auto" },
    });
  }
  if (patch.theme !== undefined) {
    track({ name: "setting_changed", params: { setting: "theme", value: patch.theme } });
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
