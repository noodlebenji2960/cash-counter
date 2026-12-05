/**
 * Which screen is showing, kept in the URL's hash (#/tills/abc) so the phone's Back gesture
 * and a reload both do the expected thing, and GitHub Pages needs no rewrite rules.
 */

import { useMemo, useSyncExternalStore } from "react";
import type { ScreenType } from "../domain/types";

export type Route =
  | { screen: ScreenType; view: "list" }
  | { screen: ScreenType; view: "detail" | "history"; id: string };

const SCREENS: ScreenType[] = ["tills", "safe"];

export function parseRoute(hash: string): Route {
  const [screenPart, id, sub] = hash.replace(/^#\/?/, "").split("/");
  const screen = SCREENS.find((s) => s === screenPart) ?? "tills";
  if (!id) return { screen, view: "list" };
  return { screen, view: sub === "history" ? "history" : "detail", id: decodeURIComponent(id) };
}

export function routeHash(route: Route): string {
  if (route.view === "list") return `#/${route.screen}`;
  const base = `#/${route.screen}/${encodeURIComponent(route.id)}`;
  return route.view === "history" ? `${base}/history` : base;
}

// How many screens deep we are inside the app, stored on each history entry: it tells
// goBack() whether the browser has a screen of ours to go back to.
const depth = (): number => {
  const state: unknown = window.history.state;
  return typeof state === "object" && state !== null && "depth" in state
    ? Number(state.depth) || 0
    : 0;
};

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("popstate", listener);
  window.addEventListener("hashchange", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
    window.removeEventListener("hashchange", listener);
  };
}

/** `replace` swaps the current screen instead of stacking a new one (switching tabs). */
export function navigate(route: Route, { replace = false } = {}): void {
  if (replace) window.history.replaceState({ depth: depth() }, "", routeHash(route));
  else window.history.pushState({ depth: depth() + 1 }, "", routeHash(route));
  // A new screen starts at its top, like a page would.
  window.scrollTo(0, 0);
  notify();
}

/** Leave a screen: step back in the browser's history, or go to `fallback` if we opened here. */
export function goBack(fallback: Route): void {
  if (depth() > 0) {
    window.history.back();
  } else {
    window.history.replaceState({ depth: 0 }, "", routeHash(fallback));
    notify();
  }
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return useMemo(() => parseRoute(hash), [hash]);
}
