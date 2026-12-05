import type { Page } from "@playwright/test";
import { expect, field, test } from "./fixtures";

// From the narrowest phone still in use to a wide desktop window.
const WIDTHS = [320, 360, 414, 600, 768, 1024, 1440];

// Phone projects have their own fixed size; the sweep runs in the desktop browsers.
test.skip(({ isMobile }) => isMobile, "desktop projects resize the window themselves");

/** Nothing sticks out sideways: the page is exactly as wide as the window. */
async function expectNoSidewaysScroll(page: Page, what: string) {
  await expect
    .poll(
      () =>
        page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      { message: `${what} is wider than the window` },
    )
    .toBeLessThanOrEqual(0);
}

/** A control is completely inside the window, left to right. */
async function expectInsideWindow(page: Page, label: string) {
  const box = await field(page, label).boundingBox();
  const width = page.viewportSize()!.width;
  expect(box, label).not.toBeNull();
  expect(box!.x, label).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width, label).toBeLessThanOrEqual(width);
  // Wide enough to show a four-digit amount.
  expect(box!.width, label).toBeGreaterThanOrEqual(48);
}

for (const width of WIDTHS) {
  test(`every screen fits a window ${width}px wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });

    // List
    await page.goto("./");
    await expectNoSidewaysScroll(page, "the list of tills");

    // Settings sheet
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
    await expectNoSidewaysScroll(page, "settings");
    await page.getByRole("button", { name: "Done" }).click();

    // A till, with the weight column switched on (the tightest layout) and long numbers
    await page.getByRole("link", { name: /Till 1/ }).click();
    await page.getByRole("button", { name: "More options" }).click();
    await page.getByRole("switch", { name: "Show weight" }).check();
    await page.getByRole("button", { name: "Close" }).click();
    // The sheet slides away first; until then the page behind it cannot be typed in.
    await expect(page.getByRole("dialog")).toBeHidden();
    await field(page, "€200 quantity").fill("9999");
    await field(page, "€0.01 quantity").fill("9999");
    await page.getByRole("button", { name: /Float breakdown/ }).click();
    await expectNoSidewaysScroll(page, "a till with weights");
    for (const label of ["€200 quantity", "€0.01 weight in grams", "€0.01 total"]) {
      await expectInsideWindow(page, label);
    }
    await expect(page.getByTestId("total-cash")).toBeVisible();

    // History
    await page.getByRole("button", { name: "More options" }).click();
    await page.getByRole("button", { name: "View history" }).click();
    await page.getByRole("button", { name: "Show table" }).click();
    await expectNoSidewaysScroll(page, "history");
    const chart = await page.locator(".chart svg").boundingBox();
    expect(chart!.x + chart!.width, "the history chart").toBeLessThanOrEqual(width);

    // A safe
    await page.goto("./#/safe/safe-1");
    await field(page, "€2 rolls").fill("9999");
    await field(page, "€0.50 loose").fill("99999");
    await field(page, "Other item 1 name").fill("A rather long description of something");
    await field(page, "Other item 1 value").fill("12345.67");
    await expectNoSidewaysScroll(page, "a safe");
    for (const label of ["€2 rolls", "€0.50 loose", "Other item 1 value"]) {
      await expectInsideWindow(page, label);
    }
    await expect(page.getByTestId("grand-total")).toBeVisible();
  });
}
