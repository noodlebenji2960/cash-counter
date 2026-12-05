/**
 * A value kept in localStorage that React can subscribe to.
 *
 * Updates are applied to the current value, never to one captured by a render, so two
 * changes in the same tick cannot overwrite each other. Other tabs of the app stay in step
 * through the browser's `storage` event.
 */

import { useSyncExternalStore } from "react";

export interface PersistentStore<T> {
  get(): T;
  set(next: T | ((prev: T) => T)): void;
  subscribe(listener: () => void): () => void;
  /** Forget the cached value: the next read comes from storage again. */
  invalidate(): void;
}

// ── Writes that did not reach storage ─────────────────────────────────────────

/** Keys whose latest write the browser refused (storage full, or blocked in private mode). */
const unsaved = new Set<string>();
const saveListeners = new Set<() => void>();

function noteSave(key: string, saved: boolean): void {
  if (saved === !unsaved.has(key)) return;
  if (saved) unsaved.delete(key);
  else unsaved.add(key);
  saveListeners.forEach((listener) => listener());
}

function subscribeToSaves(listener: () => void): () => void {
  saveListeners.add(listener);
  return () => saveListeners.delete(listener);
}

/** Whether something the user did is, right now, only in memory and would be lost on closing. */
export const saveFailed = (): boolean => unsaved.size > 0;

export function useSaveFailed(): boolean {
  return useSyncExternalStore(subscribeToSaves, saveFailed);
}

/** For tests: forget earlier failures, as on a fresh page load. */
export function resetSaveFailures(): void {
  for (const key of unsaved) noteSave(key, true);
}

// ── The store ─────────────────────────────────────────────────────────────────

/**
 * `parse` gets whatever was stored (undefined if nothing, or if it was not valid JSON) and
 * must always return a usable value, so damaged storage can never break the app.
 */
export function createPersistentStore<T>(
  key: string,
  parse: (raw: unknown) => T,
): PersistentStore<T> {
  let cached: { value: T } | undefined;
  const listeners = new Set<() => void>();

  const read = (): T => {
    let raw: unknown;
    try {
      const text = localStorage.getItem(key);
      raw = text === null ? undefined : JSON.parse(text);
    } catch {
      raw = undefined;
    }
    return parse(raw);
  };

  const notify = () => listeners.forEach((listener) => listener());

  const store: PersistentStore<T> = {
    get() {
      cached ??= { value: read() };
      return cached.value;
    },
    set(next) {
      const value = typeof next === "function" ? (next as (prev: T) => T)(store.get()) : next;
      if (Object.is(value, cached?.value)) return;
      cached = { value };
      try {
        localStorage.setItem(key, JSON.stringify(value));
        noteSave(key, true);
      } catch {
        // The count still works until the page closes; the app says so (StorageWarning).
        noteSave(key, false);
      }
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    invalidate() {
      cached = undefined;
      notify();
    },
  };

  if (typeof window !== "undefined") {
    window.addEventListener("storage", (event) => {
      // key === null means the whole storage was cleared.
      if (event.key === key || event.key === null) store.invalidate();
    });
  }

  return store;
}

export function useStore<T>(store: PersistentStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.get);
}
