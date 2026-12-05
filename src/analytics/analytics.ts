/**
 * Optional usage statistics with Google Analytics 4, only for people who said yes.
 *
 * What this file guarantees:
 *  - Nothing is loaded from Google and no cookie is set before the user allows it.
 *  - Only what `AnalyticsEvent` and `pageOf` describe can be sent: the kind of screen and a
 *    few fixed choices. Amounts, names and ids are never sent, because nothing here takes them.
 *  - Saying no later stops the reporting and deletes the cookies.
 *
 * A build without a measurement id (VITE_GA_MEASUREMENT_ID) has no analytics at all: no
 * question is asked and no setting is shown.
 */

import type { Settings, ThemePreference } from "../domain/types";
import type { Language } from "../i18n";
import type { AccentId } from "../styles/accents";
import type { Route } from "../state/route";
import { settingsStore } from "../state/stores";

declare global {
  interface Window {
    dataLayer?: unknown[];
    [gaDisable: `ga-disable-${string}`]: boolean | undefined;
  }
  interface Navigator {
    /** Global Privacy Control: the browser asks sites not to track. */
    globalPrivacyControl?: boolean;
  }
}

/** The kinds of error the browser itself names. Anything else is reported as "Other". */
const ERROR_NAMES = [
  "Error",
  "TypeError",
  "RangeError",
  "ReferenceError",
  "SyntaxError",
  "URIError",
  "DOMException",
] as const;
export type ErrorName = (typeof ERROR_NAMES)[number] | "Other";

/** Only the kind of error: its message could quote something the user typed. */
export const errorName = (error: Error): ErrorName =>
  ERROR_NAMES.find((name) => name === error.name) ?? "Other";

/**
 * Everything the app may report besides screen views. Every value is one of a fixed list:
 * add new events here, never free text.
 */
export type AnalyticsEvent =
  | { name: "count_cleared"; params: { kind: "till" | "safe"; scope: "one" | "all" } }
  | { name: "item_added"; params: { kind: "till" | "safe" } }
  | { name: "item_removed"; params: { kind: "till" | "safe" } }
  | { name: "setting_changed"; params: { setting: "language"; value: Language | "auto" } }
  | { name: "setting_changed"; params: { setting: "theme"; value: ThemePreference } }
  | { name: "setting_changed"; params: { setting: "accent"; value: AccentId } }
  | {
      name: "setting_changed";
      params: { setting: "show_weight" | "auto_scroll"; value: "on" | "off" };
    }
  | { name: "pwa_installed"; params?: undefined }
  | { name: "exception"; params: { description: ErrorName; fatal: boolean } };

export type ConsentStatus = "unavailable" | "undecided" | "granted" | "denied";

/** Cookies are kept for 13 months at most, then the visitor counts as new. */
const COOKIE_LIFETIME_SECONDS = 60 * 60 * 24 * 395;
const SCRIPT_URL = "https://www.googletagmanager.com/gtag/js";

export function measurementId(): string | undefined {
  return import.meta.env.VITE_GA_MEASUREMENT_ID || undefined;
}

/** The browser itself is telling sites not to track (Global Privacy Control or Do Not Track). */
const browserSaysNo = (): boolean =>
  navigator.globalPrivacyControl === true || navigator.doNotTrack === "1";

/**
 * Where the user stands. A browser that asks not to be tracked counts as "no" without being
 * asked; the user can still switch statistics on in Settings.
 */
export function consentStatus(choice: Settings["analytics"]): ConsentStatus {
  if (!measurementId()) return "unavailable";
  if (choice === null) return browserSaysNo() ? "denied" : "undecided";
  return choice ? "granted" : "denied";
}

// ── Screens ───────────────────────────────────────────────────────────────────

/** The kind of screen: a list, a count or the history, never which till or safe it is. */
export type ScreenKind = "tills" | "till" | "safes" | "safe" | "history";

const SCREENS: Record<ScreenKind, { path: string; title: string }> = {
  tills: { path: "tills", title: "Tills" },
  till: { path: "tills/detail", title: "Till" },
  safes: { path: "safes", title: "Safes" },
  safe: { path: "safes/detail", title: "Safe" },
  history: { path: "history", title: "History" },
};

export function screenKind(route: Route): ScreenKind {
  if (route.view === "history") return "history";
  if (route.view === "list") return route.screen;
  return route.screen === "tills" ? "till" : "safe";
}

/**
 * How a screen is reported: by its kind. The real address (#/tills/<id>) and the till's
 * name stay out of it.
 */
export function pageOf(kind: ScreenKind): { path: string; title: string } {
  const { path, title } = SCREENS[kind];
  return { path: `${import.meta.env.BASE_URL}${path}`, title };
}

// ── Talking to Google's tag ───────────────────────────────────────────────────

let scriptLoaded = false;
let active = false;
let currentScreen: ScreenKind | undefined;

// Google's tag reads the queue as a list of `arguments` objects; an array would be ignored.
function gtag(..._args: unknown[]): void {
  // oxlint-disable-next-line prefer-rest-params
  window.dataLayer?.push(arguments);
}

function displayMode(): "standalone" | "browser" {
  return window.matchMedia?.("(display-mode: standalone)").matches ? "standalone" : "browser";
}

function loadTag(id: string): void {
  window.dataLayer ??= [];
  // This app shows no advertising: those kinds of storage stay refused for good.
  gtag("consent", "default", {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    analytics_storage: "granted",
  });
  gtag("js", new Date());
  gtag("config", id, {
    // Screens are reported by sendPageView(), by their kind.
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    // Pages sites of one account share a host: keep the cookies to this app's folder.
    cookie_path: import.meta.env.BASE_URL,
    cookie_flags: window.location.protocol === "https:" ? "SameSite=Lax;Secure" : "SameSite=Lax",
    cookie_expires: COOKIE_LIFETIME_SECONDS,
  });
  gtag("set", "user_properties", {
    display_mode: displayMode(),
    app_version: import.meta.env.VITE_APP_VERSION,
  });

  const script = document.createElement("script");
  script.async = true;
  script.src = `${SCRIPT_URL}?id=${encodeURIComponent(id)}`;
  document.head.append(script);
  scriptLoaded = true;
}

function deleteCookies(): void {
  const names = document.cookie
    .split(";")
    .map((cookie) => cookie.split("=")[0]?.trim() ?? "")
    .filter((name) => name.startsWith("_ga"));
  const host = window.location.hostname;
  for (const name of names) {
    for (const path of new Set([import.meta.env.BASE_URL, "/"])) {
      for (const domain of ["", `; domain=${host}`, `; domain=.${host}`]) {
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=${path}${domain}`;
      }
    }
  }
}

function sendPageView(screen: ScreenKind): void {
  const { path, title } = pageOf(screen);
  const page = { page_title: title, page_location: `${window.location.origin}${path}` };
  // "set" makes every later event (Google's automatic ones too) carry this screen, not the
  // browser's real address and title.
  gtag("set", page);
  gtag("event", "page_view", page);
}

/** Bring reporting in line with the user's choice. Runs at start-up and when it changes. */
function applyConsent(): void {
  const id = measurementId();
  if (!id) return;
  const granted = consentStatus(settingsStore.get().analytics) === "granted";
  if (granted === active) return;
  active = granted;

  // Google's own off switch: with it set, the tag sends nothing.
  window[`ga-disable-${id}`] = !granted;
  if (granted) {
    if (scriptLoaded) gtag("consent", "update", { analytics_storage: "granted" });
    else loadTag(id);
    if (currentScreen) sendPageView(currentScreen);
  } else {
    if (scriptLoaded) gtag("consent", "update", { analytics_storage: "denied" });
    deleteCookies();
  }
}

// ── What the app calls ────────────────────────────────────────────────────────

/** Call once at start-up. Does nothing in a build without a measurement id. */
export function initAnalytics(): void {
  if (!measurementId()) return;
  applyConsent();
  settingsStore.subscribe(applyConsent);
  window.addEventListener("appinstalled", () => track({ name: "pwa_installed" }));
}

/** Report that a screen is showing. Remembered, so allowing statistics later reports it too. */
export function trackPageView(screen: ScreenKind): void {
  currentScreen = screen;
  if (active) sendPageView(screen);
}

export function track(event: AnalyticsEvent): void {
  if (active) gtag("event", event.name, event.params ?? {});
}

/** For tests: forget everything, as on a fresh page load. */
export function resetAnalytics(): void {
  scriptLoaded = false;
  active = false;
  currentScreen = undefined;
  delete window.dataLayer;
  document.head.querySelectorAll(`script[src^="${SCRIPT_URL}"]`).forEach((s) => s.remove());
}
