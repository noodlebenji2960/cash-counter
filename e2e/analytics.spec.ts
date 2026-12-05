import { GA_ID, expect, queued, test } from "./fixtures";

test.describe("before answering", () => {
  test.use({ consent: null });

  test("asks, and contacts Google only after a yes", async ({ page, googleRequests }) => {
    await page.goto("./");
    const banner = page.getByRole("region", { name: "Usage statistics" });
    await expect(banner).toBeVisible();

    // Using the app without answering sends nothing.
    await page.getByRole("link", { name: "Safes", exact: true }).click();
    expect(googleRequests).toEqual([]);
    expect(await queued(page)).toEqual([]);
    expect(await page.evaluate(() => document.cookie)).not.toContain("_ga");

    await banner.getByRole("button", { name: "Allow" }).click();
    await expect(banner).toBeHidden();
    await expect.poll(() => googleRequests.length).toBeGreaterThan(0);
    expect(googleRequests[0]).toContain(`gtag/js?id=${GA_ID}`);
  });

  test("a no is final: nothing is loaded, now or after a reload", async ({
    page,
    googleRequests,
  }) => {
    await page.goto("./");
    await page.getByRole("button", { name: "No thanks" }).click();
    await expect(page.getByRole("region", { name: "Usage statistics" })).toBeHidden();

    await page.getByRole("link", { name: /Till 1/ }).click();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Till 1" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Usage statistics" })).toBeHidden();
    expect(googleRequests).toEqual([]);
    expect(await queued(page)).toEqual([]);
  });

  test("explains what is and is not collected", async ({ page }) => {
    await page.goto("./");
    await page.getByRole("button", { name: "Privacy details" }).click();
    const dialog = page.getByRole("dialog", { name: "Privacy" });
    await expect(dialog).toContainText("They are never sent anywhere.");
    await expect(dialog).toContainText("Google Analytics");
  });

  test("the privacy sheet opens like every other sheet, not pinned to the top", async ({
    page,
  }) => {
    await page.goto("./");
    // Where a sheet normally sits on this screen: the one from Settings.
    const settled = async (name: string) => {
      const sheet = page.getByRole("dialog", { name });
      await expect(sheet).toBeVisible();
      let last = "";
      await expect
        .poll(async () => {
          const box = JSON.stringify(await sheet.boundingBox());
          const still = box === last;
          last = box;
          return still;
        })
        .toBe(true);
      return (await sheet.boundingBox())!;
    };

    await page.getByRole("button", { name: "Privacy details" }).click();
    const fromBanner = await settled("Privacy");
    await page
      .getByRole("dialog", { name: "Privacy" })
      .getByRole("button", { name: "Close" })
      .click();
    await expect(page.locator("dialog[open]")).toHaveCount(0);

    const viewport = page.viewportSize()!;
    if (viewport.width < 640) {
      // On a phone a sheet is a whole page, as every other one is.
      expect(fromBanner).toEqual({ x: 0, y: 0, width: viewport.width, height: viewport.height });
    } else {
      // Wider, a block in the middle: clear of the top edge, no wider than a sheet, centred.
      expect(fromBanner.y).toBeGreaterThan(0);
      expect(fromBanner.width).toBeLessThanOrEqual(600);
      expect(Math.abs(fromBanner.x * 2 + fromBanner.width - viewport.width)).toBeLessThanOrEqual(1);
    }
  });

  test("does not ask a browser that sends Do Not Track", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL });
    await context.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, "doNotTrack", { get: () => "1" });
    });
    const page = await context.newPage();
    await page.goto("./");
    await expect(page.getByRole("heading", { name: "Cash Counter" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Usage statistics" })).toHaveCount(0);
    await context.close();
  });
});

test.describe("with statistics allowed", () => {
  test.use({ consent: true });

  test("reports the kind of screen, never the till", async ({ page, googleRequests }) => {
    await page.goto("./");
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("button", { name: "Rename Till 2" }).click();
    await page.getByLabel("Name of Till 2").fill("Marias till");
    await page.getByLabel("Name of Till 2").press("Enter");
    await page.getByRole("button", { name: "Done" }).click();
    await page.getByRole("link", { name: /Marias till/ }).click();
    await page.getByLabel("€50 quantity", { exact: true }).fill("987");

    const calls = await queued(page);
    const pageViews = calls.filter((call) => call[0] === "event" && call[1] === "page_view");
    const base = new URL("./", page.url()).href;
    expect(pageViews.map((call) => call[2])).toEqual([
      { page_title: "Tills", page_location: `${base}tills` },
      { page_title: "Till", page_location: `${base}tills/detail` },
    ]);

    // Nothing typed or named by the user is in anything queued for, or requested from, Google.
    const sent = JSON.stringify(calls) + googleRequests.join(" ");
    expect(sent).not.toContain("Marias");
    expect(sent).not.toContain("987");
    expect(sent).not.toContain("till-2");

    // Advertising uses are refused from the start.
    expect(calls).toContainEqual([
      "consent",
      "default",
      {
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
        analytics_storage: "granted",
      },
    ]);
  });

  test("can be switched off again in Settings", async ({ page }) => {
    await page.goto("./");
    await page.getByRole("button", { name: "Settings" }).click();
    const toggle = page.getByRole("switch", { name: "Share usage statistics" });
    await expect(toggle).toBeChecked();
    await page.evaluate(() => {
      document.cookie = "_ga=GA1.1.1.1; path=/";
    });

    await toggle.uncheck();

    expect(
      await page.evaluate(
        (id) => (window as unknown as Record<string, unknown>)[`ga-disable-${id}`],
        GA_ID,
      ),
    ).toBe(true);
    expect(await queued(page)).toContainEqual([
      "consent",
      "update",
      { analytics_storage: "denied" },
    ]);
    expect(await page.evaluate(() => document.cookie)).not.toContain("_ga");
  });
});
