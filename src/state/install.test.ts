import { afterEach, describe, expect, it, vi } from "vitest";
import { installState, isStandalone, promptInstall, watchInstall } from "./install";

afterEach(() => vi.unstubAllGlobals());

const browser = (userAgent: string, extra: object = {}) =>
  vi.stubGlobal("navigator", { userAgent, maxTouchPoints: 0, ...extra });

const ANDROID =
  "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 Chrome/159.0 Mobile Safari/537.36";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1";
const IPAD =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/19.0 Safari/605.1.15";

describe("installing to the home screen", () => {
  it("is not offered where the browser gives no way to do it", () => {
    browser(ANDROID);
    expect(installState()).toBe("unavailable");
  });

  it("explains the manual steps on an iPhone, and on an iPad that calls itself a Mac", () => {
    browser(IPHONE);
    expect(installState()).toBe("ios");
    browser(IPAD, { maxTouchPoints: 5 });
    expect(installState()).toBe("ios");
    browser(IPAD); // a real Mac has no touch screen
    expect(installState()).toBe("unavailable");
  });

  it("knows when it is already running from the home screen", () => {
    browser(IPHONE, { standalone: true });
    expect(isStandalone()).toBe(true);
    expect(installState()).toBe("installed");

    browser(ANDROID);
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("standalone") }));
    expect(installState()).toBe("installed");
  });

  it("offers the browser's own prompt once it is available, and uses it only once", async () => {
    browser(ANDROID);
    watchInstall();
    const prompt = vi.fn<() => Promise<void>>().mockResolvedValue();
    window.dispatchEvent(Object.assign(new Event("beforeinstallprompt"), { prompt }));
    expect(installState()).toBe("prompt");

    await promptInstall();
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(installState()).toBe("unavailable");

    await promptInstall();
    expect(prompt).toHaveBeenCalledTimes(1);
  });

  it("stops offering once the app has been installed", () => {
    browser(ANDROID);
    watchInstall();
    window.dispatchEvent(
      Object.assign(new Event("beforeinstallprompt"), { prompt: () => Promise.resolve() }),
    );
    window.dispatchEvent(new Event("appinstalled"));
    expect(installState()).toBe("unavailable");
  });
});
