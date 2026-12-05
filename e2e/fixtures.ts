import { test as base, expect, type Page } from "@playwright/test";

export const GA_ID = "G-E2E0000000";

type Fixtures = {
  /**
   * The stored answer to the statistics question when a test starts. Default: refused, so
   * the banner is out of the way. null = never asked (the banner shows).
   */
  consent: boolean | null;
  /** Every request the page tried to make to Google. None of them leaves the test. */
  googleRequests: string[];
};

export const test = base.extend<Fixtures>({
  consent: [false, { option: true }],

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

  page: async ({ page, consent }, provide) => {
    // Anything the browser reports as an error fails the test: a script that threw, a file
    // that did not load, or something the page's security policy blocked.
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });

    if (consent !== null) {
      // Runs on every load, so only fill in the answer while nothing is stored yet.
      await page.addInitScript((analytics) => {
        const key = "cash-counter:settings";
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ analytics }));
      }, consent);
    }
    await provide(page);
    expect(errors).toEqual([]);
  },
});

export { expect };

/** An input by its exact accessible name ("€50 quantity"). */
export const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });

/** Open the app and go into a till or safe from its list. */
export async function openItem(page: Page, name: string, tab?: "Safe") {
  await page.goto("./");
  if (tab) await page.getByRole("link", { name: tab, exact: true }).click();
  await page.getByRole("link", { name: new RegExp(name) }).click();
}

/** What the page has queued for Google's tag, as plain arrays. */
export const queued = (page: Page) =>
  page.evaluate(() =>
    ((window as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? []).map((entry) =>
      Array.from(entry),
    ),
  );
