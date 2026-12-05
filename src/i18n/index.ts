/** Translations. Add a language by adding its JSON file to `resources`: nothing else lists them. */

import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./locales/en.json";
import es from "./locales/es.json";

const resources = {
  en: { translation: en },
  es: { translation: es },
};

export const FALLBACK_LANGUAGE = "en";
export const SUPPORTED_LANGUAGES = Object.keys(resources);

/** The first of the browser's languages that the app speaks. */
export function detectLanguage(): string {
  const preferred = typeof navigator === "undefined" ? [] : (navigator.languages ?? []);
  return (
    preferred
      .map((tag) => tag.toLowerCase().split("-")[0] ?? "")
      .find((code) => SUPPORTED_LANGUAGES.includes(code)) ?? FALLBACK_LANGUAGE
  );
}

/** A stored choice wins; null (or a language since removed) follows the browser. */
export function resolveLanguage(choice: string | null): string {
  return choice && SUPPORTED_LANGUAGES.includes(choice) ? choice : detectLanguage();
}

/**
 * The locale for numbers and dates: the browser's regional variant of the app's language when
 * it has one ("en-GB" rather than "en"), so dates and decimals look the way the user expects.
 */
export function formatLocale(language: string): string {
  const preferred = typeof navigator === "undefined" ? [] : (navigator.languages ?? []);
  return preferred.find((tag) => tag.toLowerCase().split("-")[0] === language) ?? language;
}

/** A language's name in that language ("Español"), from the browser's own data. */
export function languageName(code: string): string {
  const name = new Intl.DisplayNames([code], { type: "language" }).of(code) ?? code;
  return name.charAt(0).toLocaleUpperCase(code) + name.slice(1);
}

void i18n.use(initReactI18next).init({
  resources,
  lng: detectLanguage(),
  fallbackLng: FALLBACK_LANGUAGE,
  interpolation: { escapeValue: false }, // React escapes already
  initAsync: false, // resources are bundled, so t() works straight after import
});

export default i18n;
