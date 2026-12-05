/**
 * Getting the app onto the home screen, which is where a phone app belongs: it then opens
 * full screen, works offline, and the phone no longer clears its data after a week unused
 * (as Safari does for sites that are only visited).
 *
 * Android and desktop browsers hand the page an event that can open their install prompt.
 * On iPhone and iPad there is no such thing: installing is a step in Safari's Share menu,
 * so there the app can only explain it.
 */

import { useSyncExternalStore } from "react";

type InstallPromptEvent = Event & { prompt(): Promise<unknown> };

export type InstallState = "installed" | "prompt" | "ios" | "unavailable";

let promptEvent: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** Running from the home screen rather than in a browser tab. */
export function isStandalone(): boolean {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** iPhone, iPod, or iPad (which calls itself a Mac but has a touch screen). */
function isIos(): boolean {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1)
  );
}

export function installState(): InstallState {
  if (isStandalone()) return "installed";
  if (promptEvent) return "prompt";
  if (isIos()) return "ios";
  return "unavailable";
}

/** Open the browser's own install prompt. It can be shown once per page load. */
export async function promptInstall(): Promise<void> {
  const event = promptEvent;
  if (!event) return;
  promptEvent = null;
  notify();
  await event.prompt().catch(() => {});
}

/** Call once at start-up: from then on the app knows whether it can offer to install. */
export function watchInstall(): void {
  window.addEventListener("beforeinstallprompt", (event) => {
    promptEvent = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    promptEvent = null;
    notify();
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useInstallState(): InstallState {
  return useSyncExternalStore(subscribe, installState);
}
