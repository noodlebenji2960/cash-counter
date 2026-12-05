import { describe, expect, it } from "vitest";
import i18n, { SUPPORTED_LANGUAGES, formatLocale, languageName, resolveLanguage } from ".";
import en from "./locales/en.json";
import es from "./locales/es.json";

const locales: Record<string, Record<string, string>> = { en, es };
const placeholders = (text: string) => (text.match(/{{\w+}}/g) ?? []).sort();

describe("translations", () => {
  it("has a file for every supported language", () => {
    expect(Object.keys(locales).sort()).toEqual([...SUPPORTED_LANGUAGES].sort());
  });

  it.each(Object.keys(locales))("%s has exactly the keys of English", (language) => {
    expect(Object.keys(locales[language]!).sort()).toEqual(Object.keys(en).sort());
  });

  it.each(Object.keys(locales))("%s uses the same {{placeholders}} as English", (language) => {
    for (const [key, text] of Object.entries(en)) {
      expect(placeholders(locales[language]![key] ?? ""), key).toEqual(placeholders(text));
    }
  });

  it("leaves no text empty", () => {
    for (const texts of Object.values(locales)) {
      for (const [key, text] of Object.entries(texts)) expect(text.trim(), key).not.toBe("");
    }
  });

  it("has no text the app never shows", () => {
    const sources = import.meta.glob<string>(["../**/*.{ts,tsx}", "!../**/*.test.{ts,tsx}"], {
      query: "?raw",
      import: "default",
      eager: true,
    });
    const code = Object.values(sources).join("\n");
    const unused = Object.keys(en).filter((key) => !code.includes(`"${key}"`));
    expect(unused).toEqual([]);
  });
});

describe("language choice", () => {
  it("uses a stored choice, and the browser's language otherwise", () => {
    expect(resolveLanguage("es")).toBe("es");
    expect(resolveLanguage(null)).toBe("en"); // jsdom's browser speaks en-US
    expect(resolveLanguage("xx")).toBe("en"); // a language the app does not have
  });

  it("formats with the browser's regional variant of the app's language", () => {
    expect(formatLocale("en")).toBe("en-US");
    expect(formatLocale("es")).toBe("es"); // the browser has no Spanish variant
  });

  it("names languages in their own language", () => {
    expect(languageName("en")).toBe("English");
    expect(languageName("es")).toBe("Español");
  });

  it("switches language", async () => {
    await i18n.changeLanguage("es");
    expect(i18n.t("tillName", { n: 2 })).toBe("Caja 2");
    await i18n.changeLanguage("en");
    expect(i18n.t("tillName", { n: 2 })).toBe("Till 2");
  });
});
