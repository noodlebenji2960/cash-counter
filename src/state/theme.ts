/** Applies the chosen appearance and language to the page itself. */

import i18n, { resolveLanguage } from "../i18n";
import type { Settings } from "../domain/types";
import { accentColour } from "../styles/accents";
import { duration } from "./motion";
import { settingsStore } from "./stores";

/**
 * The page background of the theme now in force. Read from a fresh element: while the
 * colours are easing over, the page itself would still report the old one.
 */
function pageBackground(): string {
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;background:var(--bg)";
  document.documentElement.append(probe);
  const colour = getComputedStyle(probe).backgroundColor;
  probe.remove();
  return colour;
}

let switchTimer: number | undefined;

function applyTheme(theme: Settings["theme"], animate: boolean): void {
  const root = document.documentElement;
  if ((root.dataset.theme ?? "system") === theme) return;

  if (animate) {
    // For a moment every colour is allowed to ease over instead of snapping.
    root.classList.add("theme-switching");
    window.clearTimeout(switchTimer);
    // Until the colour transition in base.css has finished, and a moment more.
    switchTimer = window.setTimeout(
      () => root.classList.remove("theme-switching"),
      duration("--dur-slow") + 50,
    );
  }

  if (theme === "system") delete root.dataset.theme;
  else root.dataset.theme = theme;

  // The browser paints its own bars in theme-color. The two tags in index.html follow the
  // system; a forced theme has to override both with the colour actually on screen.
  const background = pageBackground();
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    meta.dataset.system ??= meta.content;
    meta.content = theme === "system" ? (meta.dataset.system ?? meta.content) : background;
  });
}

/** The chosen accent replaces the one in tokens.css; everything drawn in it follows. */
function applyAccent(accent: Settings["accent"]): void {
  document.documentElement.style.setProperty("--accent", accentColour(accent));
}

function applyLanguage(choice: Settings["language"]): void {
  const language = resolveLanguage(choice);
  if (i18n.language !== language) void i18n.changeLanguage(language);
  document.documentElement.lang = language;
}

/** Apply the stored settings now, and again whenever they change. */
export function syncSettingsToPage(): void {
  const apply = (animate: boolean) => {
    const settings = settingsStore.get();
    applyTheme(settings.theme, animate);
    applyAccent(settings.accent);
    applyLanguage(settings.language);
  };
  apply(false);
  settingsStore.subscribe(() => apply(true));
}
