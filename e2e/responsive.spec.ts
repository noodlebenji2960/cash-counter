import type { Page } from "@playwright/test";
import { expect, field, openBreakdown, setFloat, sheetsClosed, test } from "./fixtures";

// From the narrowest phone still in use to a wide desktop window.
// The narrowest phone, a large phone, a tablet and a desktop.
const WIDTHS = [320, 414, 768, 1440];

// Phone projects have their own fixed size; the sweep runs in the desktop browsers.
test.skip(({ isMobile }) => isMobile, "desktop projects resize the window themselves");

/**
 * Nothing sticks out sideways. The page clips what is too wide instead of scrolling, so
 * asking the document alone would always say "fine": the screen, any open sheet and anything
 * else that clips or scrolls on its own are each asked whether their content fits.
 */
async function expectNoSidewaysScroll(page: Page, what: string) {
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          [
            document.documentElement,
            ...document.querySelectorAll(
              // (The history's table is left out: a column for each line, it may scroll sideways.)
              ".app, dialog[open] .dialog__body, .dock__panel, .pivot__view",
            ),
          ].map((box) => `${box.className || "page"}: ${box.scrollWidth - box.clientWidth}`),
        ),
      { message: `${what} is wider than the window` },
    )
    .toEqual(expect.not.arrayContaining([expect.not.stringMatching(/: 0$/)]));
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

test("the check for sideways scroll notices content that is too wide", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("./");
  await expectNoSidewaysScroll(page, "the list of tills");
  await page.evaluate(() => {
    const wide = document.createElement("div");
    wide.style.cssText = "width: 600px; height: 10px";
    document.querySelector(".screen")!.append(wide);
  });
  await expect(expectNoSidewaysScroll(page, "a deliberately wide screen")).rejects.toThrow();
});

for (const width of WIDTHS) {
  test(`every screen fits a window ${width}px wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });

    // List
    await page.goto("./");
    await expectNoSidewaysScroll(page, "the list of tills");

    // Settings sheet, with a name being edited and a question on top of it
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
    await page.getByRole("button", { name: "Rename Till 1" }).click();
    await expectNoSidewaysScroll(page, "settings");
    await page.getByRole("button", { name: "Delete all data" }).click();
    await expectNoSidewaysScroll(page, "a question in settings");
    await page.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: "Done" }).click();
    await sheetsClosed(page);

    // A till, with the weight column switched on (the tightest layout), long numbers, a
    // row that says what is wrong with it and a float that cannot be made
    await page.getByRole("link", { name: /Till 1/ }).click();
    await page.getByRole("button", { name: "More options" }).click();
    await page.getByRole("switch", { name: "Show weight" }).check();
    await page.getByRole("button", { name: "Close" }).click();
    await sheetsClosed(page);
    await field(page, "€200 quantity").fill("9999");
    await field(page, "€0.01 quantity").fill("9999");
    await field(page, "€2 weight in grams").fill("90");
    await field(page, "€5 total").fill("3");
    await setFloat(page, "99999.50");
    await expect(page.getByRole("alert")).toHaveCount(2);
    await openBreakdown(page, "Bank breakdown");
    await expectNoSidewaysScroll(page, "a till with weights");
    for (const label of ["€200 quantity", "€0.01 weight in grams", "€0.01 total"]) {
      await field(page, label).scrollIntoViewIfNeeded();
      await expectInsideWindow(page, label);
    }
    // Both figures of the total are readable in full.
    for (const id of ["total-cash", "to-bank"]) {
      const figure = page.getByTestId(id);
      await expect(figure).toBeVisible();
      const box = (await figure.boundingBox())!;
      expect(box.x, id).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, id).toBeLessThanOrEqual(width);
    }

    // History
    await page.goto("./#/history");
    await page.getByRole("button", { name: "Show table" }).click();
    await expectNoSidewaysScroll(page, "history");
    const chart = await page.locator(".chart svg").boundingBox();
    expect(chart!.x + chart!.width, "the history chart").toBeLessThanOrEqual(width);

    // A safe
    await page.goto("./#/safes/safe-1");
    await field(page, "€2 rolls").fill("9999");
    await field(page, "€0.50 loose").fill("99999");
    await field(page, "Other item 1 name").fill("A rather long description of something");
    await field(page, "Other item 1 value").fill("12345.67");
    await expectNoSidewaysScroll(page, "a safe");
    for (const label of ["€2 rolls", "€0.50 loose", "Other item 1 value"]) {
      await field(page, label).scrollIntoViewIfNeeded();
      await expectInsideWindow(page, label);
    }
    await expect(page.getByTestId("grand-total")).toBeVisible();
  });
}
