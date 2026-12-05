/** Applies the chosen appearance and language to the page itself. */

import i18n, { resolveLanguage } from "../i18n";
import type { Settings } from "../domain/types";
import { settingsStore } from "./stores";

function applyTheme(theme: Settings["theme"]): void {
  const root = document.documentElement;
  if (theme === "system") delete root.dataset.theme;
  else root.dataset.theme = theme;

  // The browser paints its own bars in theme-color. The two tags in index.html follow the
  // system; a forced theme has to override both with the colour actually on screen.
  const background = getComputedStyle(document.body).backgroundColor;
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    meta.dataset.system ??= meta.content;
    meta.content = theme === "system" ? (meta.dataset.system ?? meta.content) : background;
  });
}

function applyLanguage(choice: Settings["language"]): void {
  const language = resolveLanguage(choice);
  if (i18n.language !== language) void i18n.changeLanguage(language);
  document.documentElement.lang = language;
}

/** Apply the stored settings now, and again whenever they change. */
export function syncSettingsToPage(): void {
  const apply = () => {
    const settings = settingsStore.get();
    applyTheme(settings.theme);
    applyLanguage(settings.language);
  };
  apply();
  settingsStore.subscribe(apply);
}
