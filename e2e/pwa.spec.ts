import { expect, field, test } from "./fixtures";

test(
  "is installable: manifest, icons and a service worker",
  { tag: "@smoke" },
  async ({ page, request }) => {
    await page.goto("./");

    const href = await page.locator('link[rel="manifest"]').getAttribute("href");
    expect(href).toBeTruthy();
    const manifestUrl = new URL(href!, page.url());
    const manifest = (await (await request.get(manifestUrl.href)).json()) as {
      name: string;
      display: string;
      start_url: string;
      scope: string;
      icons: { src: string; sizes: string; purpose?: string }[];
    };

    expect(manifest.name).toBe("Cash Counter");
    expect(manifest.display).toBe("standalone");
    // The app must start inside its own folder, wherever it is served from.
    const appPath = new URL("./", page.url()).pathname;
    expect(manifest.start_url).toBe(appPath);
    expect(manifest.scope).toBe(appPath);

    expect(manifest.icons.some((icon) => icon.sizes === "192x192")).toBe(true);
    expect(manifest.icons.some((icon) => icon.sizes === "512x512")).toBe(true);
    expect(manifest.icons.some((icon) => icon.purpose === "maskable")).toBe(true);
    for (const icon of manifest.icons) {
      const response = await request.get(new URL(icon.src, manifestUrl).href);
      expect(response.ok(), icon.src).toBe(true);
    }

    await expect
      .poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state))
      .toBe("activated");
  },
);

test(
  "keeps working with no connection",
  { tag: "@smoke" },
  async ({ page, context, browserName }) => {
    await page.goto("./");
    await page.evaluate(() => navigator.serviceWorker.ready);
    // The first visit installs the service worker; from the next load on it serves the app.
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
      .toBe(true);

    // No connection from here on. Firefox's own "offline" switch also blocks pages a service
    // worker could serve, so there every request that reaches the network is failed instead;
    // WebKit in turn refuses a page load that a test has interfered with.
    if (browserName === "firefox") {
      await context.route("**/*", (route) => route.abort("internetdisconnected"));
    } else {
      await context.setOffline(true);
    }
    await page.reload();

    await expect(page.getByRole("heading", { name: "Cash Counter" })).toBeVisible();
    await page.getByRole("link", { name: /Till 1/ }).click();
    await field(page, "€10 quantity").fill("7");
    await expect(page.getByTestId("total-cash")).toHaveText("€70.00");

    await page.reload();
    await expect(field(page, "€10 quantity")).toHaveValue("7");
  },
);

test.describe("the offer to install", () => {
  test.use({ askInstall: true });

  test("explains the steps on an iPhone, and stays away once put off", async ({
    page,
    isMobile,
    browserName,
  }) => {
    test.skip(!(isMobile && browserName === "webkit"), "only an iPhone gets the steps to follow");
    await page.goto("./");
    const offer = page.getByRole("region", { name: "Put Cash Counter on your home screen" });
    await expect(offer).toBeVisible();
    await expect(offer).toContainText("Add to Home Screen");

    await offer.getByRole("button", { name: "Not now" }).click();
    await expect(offer).toBeHidden();
    await page.reload();
    await expect(page.getByRole("link", { name: /Till 1/ })).toBeVisible();
    await expect(offer).toBeHidden();
  });

  test("is not made where the browser gives no way to install", async ({
    page,
    isMobile,
    browserName,
  }) => {
    test.skip(isMobile && browserName === "webkit", "an iPhone is always offered the steps");
    await page.goto("./");
    await expect(page.getByRole("link", { name: /Till 1/ })).toBeVisible();
    await expect(page.getByRole("region", { name: /home screen/ })).toHaveCount(0);
  });
});
