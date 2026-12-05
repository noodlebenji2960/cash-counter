import { test as base, expect, type Locator, type Page } from "@playwright/test";

export const GA_ID = "G-E2E0000000";

/** Where the app keeps things in localStorage (src/state/storageKeys.ts). */
export const storageKey = (name: "config" | "cashup" | "history" | "settings") =>
  `cash-counter:3:${name}`;

type Fixtures = {
  /**
   * The stored answer to the statistics question when a test starts. Default: refused, so
   * the banner is out of the way. null = never asked (the banner shows).
   */
  consent: boolean | null;
  /**
   * Whether the offer to install the app may show (it does on the iPhone project). Default:
   * no, as if it had just been put off, so it covers nothing a test needs.
   */
  askInstall: boolean;
  /** Every request the page tried to make to Google. None of them leaves the test. */
  googleRequests: string[];
};

/**
 * What a browser says about the page without anything being wrong: Safari does not know the
 * viewport's interactive-widget (how the page meets the phone's keyboard) and says it ignores it.
 */
const BROWSER_NOTES = /^Viewport argument key "interactive-widget" not recognized and ignored\.$/;

export const test = base.extend<Fixtures>({
  consent: [false, { option: true }],
  askInstall: [false, { option: true }],

  googleRequests: [
    async ({ context }, provide) => {
      const requests: string[] = [];
      await context.route(
        /googletagmanager\.com|google-analytics\.com|analytics\.google\.com/,
        async (route) => {
          requests.push(route.request().url());
          await route.fulfill({ status: 200, contentType: "application/javascript", body: "" });
        },
      );
      await provide(requests);
    },
    { auto: true },
  ],

  page: async ({ page, consent, askInstall }, provide) => {
    // Anything the browser reports as an error fails the test: a script that threw, a file
    // that did not load, or something the page's security policy blocked.
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error" && !BROWSER_NOTES.test(message.text())) {
        errors.push(message.text());
      }
    });

    // Runs on every load, so only fill in the answers while nothing is stored yet.
    const settings = {
      ...(consent !== null ? { analytics: consent } : {}),
      ...(askInstall ? {} : { installPutOffAt: Date.now() }),
    };
    if (Object.keys(settings).length > 0) {
      await page.addInitScript(
        ({ key, value }) => {
          if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
        },
        { key: storageKey("settings"), value: settings },
      );
    }
    await provide(page);
    expect(errors).toEqual([]);
  },
});

export { expect };

/** An input by its exact accessible name ("€50 quantity"). */
export const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });

/** Open the app and go into a till or safe from its list. */
export async function openItem(page: Page, name: string, tab?: "Safes") {
  await page.goto("./");
  if (tab) await page.getByRole("link", { name: tab, exact: true }).click();
  await page.getByRole("link", { name: new RegExp(name) }).click();
}

/** Press a control the way this device does: a finger on a phone, the mouse elsewhere. */
export async function press(
  control: Locator,
  isMobile: boolean,
  position?: { x: number; y: number },
) {
  if (isMobile) await control.tap({ position });
  else await control.click({ position });
}

/** Wait until no sheet is open: while one slides away, the page behind cannot be typed in. */
export const sheetsClosed = (page: Page) => expect(page.locator("dialog[open]")).toHaveCount(0);

/** Set Till 1's float the way it is done, in Settings, and come back to where we were. */
export async function setFloat(page: Page, amount: string) {
  const back = page.url();
  await page.goto("./");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByLabel("Float of Till 1", { exact: true }).fill(amount);
  await page.getByRole("button", { name: "Done" }).click();
  await sheetsClosed(page);
  await page.goto(back);
}

/** Open one of the breakdowns waiting at the foot of the screen. */
export async function openBreakdown(
  page: Page,
  name: "Float breakdown" | "Bank breakdown" | "Totals",
) {
  await page.getByRole("button", { name: new RegExp(name) }).click();
  return page.getByRole("region", { name });
}

/** What the page has queued for Google's tag, as plain arrays. */
export const queued = (page: Page) =>
  page.evaluate(() =>
    ((window as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? []).map((entry) =>
      Array.from(entry),
    ),
  );
