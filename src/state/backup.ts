/**
 * Everything the app keeps, as one file the user can put somewhere safe and load again:
 * on another phone, in the installed app, or after the browser has cleared its data.
 */

import type { History } from "../domain/history";
import type { Cashup, Config, Settings } from "../domain/types";
import {
  cashupStore,
  configStore,
  historyStore,
  parseCashup,
  parseConfig,
  parseHistory,
  parseSettings,
  reloadStores,
  settingsStore,
} from "./stores";
import { fromV2 } from "./migrate";
import { SCHEMA, storageKey } from "./storageKeys";

const APP = "cash-counter";

/**
 * Whether statistics are allowed, and whether installing was put off, are answers given on
 * one device: they stay out of the file.
 */
type PortableSettings = Omit<Settings, "analytics" | "installPutOffAt">;

export interface Backup {
  app: typeof APP;
  /** The shape of the rest (see storageKeys.ts). */
  schema: number;
  savedAt: string;
  config: Config;
  cashup: Cashup;
  history: History;
  settings: PortableSettings;
}

export function createBackup(now: Date = new Date()): Backup {
  const {
    analytics: _analytics,
    installPutOffAt: _installPutOffAt,
    ...settings
  } = settingsStore.get();
  return {
    app: APP,
    schema: SCHEMA,
    savedAt: now.toISOString(),
    config: configStore.get(),
    cashup: cashupStore.get(),
    history: historyStore.get(),
    settings,
  };
}

/** "cash-counter-2026-12-05.json", by the device's own calendar. */
export function backupFileName(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${APP}-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

export type BackupReading =
  | {
      ok: true;
      config: Config;
      cashup: Cashup;
      history: History;
      settings: PortableSettings;
      /** When it was saved; undefined if the file does not say. */
      savedAt: number | undefined;
    }
  /** Not a backup of this app at all, or one made by a version newer than this one. */
  | { ok: false; reason: "unreadable" | "newer" };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Check a file's text before anything is replaced. What it holds goes through the same
    repairs as what is read from storage. */
export function readBackup(text: string): BackupReading {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, reason: "unreadable" };
  }
  if (!isRecord(raw) || raw.app !== APP || typeof raw.schema !== "number") {
    return { ok: false, reason: "unreadable" };
  }
  if (raw.schema > SCHEMA) return { ok: false, reason: "newer" };
  if (raw.schema < 2 || !isRecord(raw.config) || !isRecord(raw.cashup)) {
    return { ok: false, reason: "unreadable" };
  }
  // A file from version 2 (the first that could make one) is read as that version's storage.
  const stored = raw.schema === 2 ? fromV2(raw) : raw;

  const savedAt = typeof raw.savedAt === "string" ? Date.parse(raw.savedAt) : Number.NaN;
  const {
    analytics: _analytics,
    installPutOffAt: _installPutOffAt,
    ...settings
  } = parseSettings(raw.settings);
  return {
    ok: true,
    config: parseConfig(raw.config),
    cashup: parseCashup(raw.cashup),
    history: parseHistory(stored.history),
    settings,
    savedAt: Number.isFinite(savedAt) ? savedAt : undefined,
  };
}

/** Replace everything in this browser with what a backup holds. */
export function restoreBackup(backup: Extract<BackupReading, { ok: true }>): void {
  configStore.set(backup.config);
  cashupStore.set(backup.cashup);
  historyStore.set(backup.history);
  settingsStore.set((current) => ({
    ...backup.settings,
    analytics: current.analytics,
    installPutOffAt: current.installPutOffAt,
  }));
}

/**
 * Forget every till, safe, count and the history, including what an earlier version of the
 * app left behind. The settings stay: they hold nothing that was counted.
 */
export function deleteEverything(): void {
  for (const name of ["config", "cashup", "history"] as const) {
    try {
      localStorage.removeItem(storageKey(name));
      localStorage.removeItem(storageKey(name, 1));
    } catch {
      // Storage is blocked, so nothing was kept there in the first place.
    }
  }
  reloadStores();
}

/**
 * Hand the backup to the user: through the phone's share sheet where there is one that takes
 * files (the way to save a file from an app on the home screen), as a download elsewhere.
 */
export async function saveBackupFile(): Promise<"saved" | "cancelled"> {
  const file = new File([JSON.stringify(createBackup(), null, 2)], backupFileName(), {
    type: "application/json",
  });

  const touch = window.matchMedia?.("(pointer: coarse)").matches === true;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "saved";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
      // Sharing failed for another reason: fall back to a download.
    }
  }

  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  // Not at once: the download has to start reading it first.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "saved";
}
