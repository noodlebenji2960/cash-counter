import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearTill, updateSettings } from "../state/actions";
import {
  consentStatus,
  errorName,
  initAnalytics,
  measurementId,
  pageOf,
  resetAnalytics,
  screenKind,
  track,
  trackPageView,
} from "./analytics";

const ID = "G-TEST123";

/** What has been queued for Google's tag, as plain arrays. */
const queued = (): unknown[][] =>
  (window.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>));
const events = (name: string) => queued().filter((call) => call[0] === "event" && call[1] === name);
const tagScripts = () => document.head.querySelectorAll('script[src*="googletagmanager.com"]');

beforeEach(() => {
  resetAnalytics();
  vi.stubEnv("VITE_GA_MEASUREMENT_ID", ID);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  delete window[`ga-disable-${ID}`];
});

describe("a build without a measurement id", () => {
  beforeEach(() => vi.stubEnv("VITE_GA_MEASUREMENT_ID", ""));

  it("has no analytics, whatever the stored choice says", () => {
    expect(measurementId()).toBeUndefined();
    expect(consentStatus(null)).toBe("unavailable");
    expect(consentStatus(true)).toBe("unavailable");
  });

  it("loads and queues nothing", () => {
    updateSettings({ analytics: true });
    initAnalytics();
    trackPageView("tills");
    expect(tagScripts()).toHaveLength(0);
    expect(window.dataLayer).toBeUndefined();
  });
});

describe("before the user has answered", () => {
  it("is undecided", () => {
    expect(consentStatus(null)).toBe("undecided");
  });

  it("loads nothing from Google and queues nothing", () => {
    initAnalytics();
    trackPageView("tills");
    track({ name: "pwa_installed" });
    expect(tagScripts()).toHaveLength(0);
    expect(window.dataLayer).toBeUndefined();
  });

  it("takes a browser's do-not-track signal as a no, without asking", () => {
    vi.stubGlobal("navigator", { ...navigator, doNotTrack: "1", languages: ["en"] });
    expect(consentStatus(null)).toBe("denied");
    vi.stubGlobal("navigator", { ...navigator, doNotTrack: null, globalPrivacyControl: true });
    expect(consentStatus(null)).toBe("denied");
    // The user can still switch statistics on themselves.
    expect(consentStatus(true)).toBe("granted");
  });
});

describe("once the user allows statistics", () => {
  it("loads Google's tag for this measurement id", () => {
    initAnalytics();
    updateSettings({ analytics: true });
    expect(tagScripts()).toHaveLength(1);
    expect(tagScripts()[0]).toHaveAttribute("src", expect.stringContaining(`id=${ID}`));
  });

  it("refuses all advertising uses and configures the tag conservatively", () => {
    updateSettings({ analytics: true });
    initAnalytics();

    expect(queued()).toContainEqual([
      "consent",
      "default",
      {
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
        analytics_storage: "granted",
      },
    ]);
    const config = queued().find((call) => call[0] === "config");
    expect(config?.[1]).toBe(ID);
    expect(config?.[2]).toMatchObject({
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_path: import.meta.env.BASE_URL,
    });
  });

  it("reports the screen that was already showing", () => {
    initAnalytics();
    trackPageView("safe");
    expect(window.dataLayer).toBeUndefined();

    updateSettings({ analytics: true });
    expect(events("page_view")).toHaveLength(1);
    expect(events("page_view")[0]?.[2]).toMatchObject({ page_title: "Safe" });
  });

  it("reports later screens and events", () => {
    updateSettings({ analytics: true });
    initAnalytics();
    trackPageView("till");
    trackPageView("history");
    clearTill("till-1");

    expect(
      events("page_view").map((call) => (call[2] as { page_title: string }).page_title),
    ).toEqual(["Till", "History"]);
    expect(events("count_cleared")).toEqual([
      ["event", "count_cleared", { kind: "till", scope: "one" }],
    ]);
  });

  it("loads the tag only once, however often the choice changes", () => {
    initAnalytics();
    updateSettings({ analytics: true });
    updateSettings({ analytics: false });
    updateSettings({ analytics: true });
    expect(tagScripts()).toHaveLength(1);
    expect(window[`ga-disable-${ID}`]).toBe(false);
  });
});

describe("what is reported about a screen", () => {
  it("is its kind, under the app's folder", () => {
    const base = import.meta.env.BASE_URL;
    expect(pageOf("tills")).toEqual({ path: `${base}tills`, title: "Tills" });
    expect(pageOf("safe")).toEqual({ path: `${base}safes/detail`, title: "Safe" });
    expect(pageOf("history")).toEqual({ path: `${base}history`, title: "History" });
  });

  it("is worked out from the address without keeping any of it", () => {
    expect(screenKind({ view: "list", screen: "tills" })).toBe("tills");
    expect(screenKind({ view: "list", screen: "safes" })).toBe("safes");
    expect(screenKind({ view: "detail", screen: "tills", id: "secret" })).toBe("till");
    expect(screenKind({ view: "detail", screen: "safes", id: "secret" })).toBe("safe");
    expect(screenKind({ view: "history", series: "safes" })).toBe("history");
  });

  it("never includes the till's id or the real address", () => {
    updateSettings({ analytics: true });
    initAnalytics();
    window.history.replaceState(null, "", "#/tills/secret-till-id");
    document.title = "Maria's till";
    trackPageView("till");

    const sent = JSON.stringify(queued());
    expect(sent).not.toContain("secret-till-id");
    expect(sent).not.toContain("Maria");
    expect(events("page_view")[0]?.[2]).toEqual({
      page_title: "Till",
      page_location: `${window.location.origin}${import.meta.env.BASE_URL}tills/detail`,
    });
  });
});

describe("when the user says no again", () => {
  it("stops reporting, tells the tag, and deletes its cookies", () => {
    initAnalytics();
    updateSettings({ analytics: true });
    document.cookie = "_ga=GA1.1.111.222; path=/";
    document.cookie = "_ga_TEST123=GS1.1.333; path=/";
    document.cookie = "other=kept; path=/";

    updateSettings({ analytics: false });

    expect(window[`ga-disable-${ID}`]).toBe(true);
    expect(queued()).toContainEqual(["consent", "update", { analytics_storage: "denied" }]);
    expect(document.cookie).not.toContain("_ga");
    expect(document.cookie).toContain("other=kept");

    const before = queued().length;
    trackPageView("tills");
    track({ name: "pwa_installed" });
    expect(queued()).toHaveLength(before);
  });
});

describe("what is reported about an error", () => {
  it("is the kind the browser names, and nothing a page could have made up", () => {
    expect(errorName(new TypeError("could not read Maria's till"))).toBe("TypeError");
    expect(errorName(new Error("plain"))).toBe("Error");

    class TillOfMaria extends Error {
      override name = "TillOfMaria";
    }
    expect(errorName(new TillOfMaria())).toBe("Other");
  });
});
