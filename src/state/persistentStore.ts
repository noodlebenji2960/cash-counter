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
      } catch {
        // Storage full or blocked (private mode): the count still works until the tab closes.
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
