/**
 * Which screen is showing, kept in the URL's hash (#/tills/abc) so the phone's Back gesture
 * and a reload both do the expected thing, and GitHub Pages needs no rewrite rules.
 */

import { useMemo, useSyncExternalStore } from "react";
import type { ScreenType } from "../domain/types";

export type Route =
  | { view: "list"; screen: ScreenType }
  | { view: "detail"; screen: ScreenType; id: string }
  /** The history of counts: of all the tills (or safes), or of one of them. */
  | { view: "history"; series: ScreenType; id?: string };

export const HOME: Route = { view: "list", screen: "tills" };

/** A part of the address as it was before encoding; undefined if it is not valid. */
function decode(part: string | undefined): string | undefined {
  try {
    return part ? decodeURIComponent(part) : undefined;
  } catch {
    return undefined;
  }
}

/** Any address at all leads somewhere: what cannot be read falls back to a list. */
export function parseRoute(hash: string): Route {
  const [first, second, third] = hash.replace(/^#\/?/, "").split("/");
  if (first === "history") {
    const series: ScreenType = second === "safes" ? "safes" : "tills";
    const item = decode(third);
    return item ? { view: "history", series, id: item } : { view: "history", series };
  }

  // "safe" is how the first version spelt it: old links still open.
  const screen: ScreenType = first === "safes" || first === "safe" ? "safes" : "tills";
  const id = decode(second);
  if (!id) return { view: "list", screen };
  // The first version reached the history through a till or safe.
  if (third === "history") return { view: "history", series: screen, id };
  return { view: "detail", screen, id };
}

export function routeHash(route: Route): string {
  if (route.view === "history") {
    if (route.id) return `#/history/${route.series}/${encodeURIComponent(route.id)}`;
    return route.series === "safes" ? "#/history/safes" : "#/history";
  }
  if (route.view === "list") return `#/${route.screen}`;
  return `#/${route.screen}/${encodeURIComponent(route.id)}`;
}

// How many screens deep we are inside the app, stored on each history entry: it tells
// goBack() whether the browser has a screen of ours to go back to.
const depth = (): number => {
  const state: unknown = window.history.state;
  return typeof state === "object" && state !== null && "depth" in state
    ? Number(state.depth) || 0
    : 0;
};

/** Which way the last move went: deeper in, back out, or sideways between tabs. */
export type NavDirection = "forward" | "back" | "tab";

let direction: NavDirection = "forward";
let lastDepth = typeof window === "undefined" ? 0 : depth();

/** For the screen's entrance: a new screen slides in from the side it was reached from. */
export const navDirection = (): NavDirection => direction;

// The browser's own Back and Forward: work out which one from how deep we now are.
// Registered before any component subscribes, so the direction is set before they render.
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    const now = depth();
    direction = now < lastDepth ? "back" : "forward";
    lastDepth = now;
  });
}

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
  direction = replace ? "tab" : "forward";
  lastDepth = depth();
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
    direction = "back";
    lastDepth = 0;
    notify();
  }
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return useMemo(() => parseRoute(hash), [hash]);
}
