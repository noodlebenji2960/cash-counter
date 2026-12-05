import type { Page } from "@playwright/test";
import { expect, field, openItem, sheetsClosed, test } from "./fixtures";

/**
 * Every element on screen, as the browser actually draws it, with a rounded corner. The
 * stylesheets are checked as text elsewhere (build/style.test.ts); this also catches what a
 * browser rounds by itself, such as its own form controls.
 */
const roundedOnScreen = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("*")]
      .filter((element) => element.getClientRects().length > 0)
      .filter((element) => {
        const style = getComputedStyle(element);
        return [
          style.borderTopLeftRadius,
          style.borderTopRightRadius,
          style.borderBottomRightRadius,
          style.borderBottomLeftRadius,
        ].some((radius) => radius !== "0px");
      })
      .map((element) => element.outerHTML.slice(0, 80)),
  );

test.describe("no rounded corners anywhere", () => {
  test("on the lists, a till, a safe and the history", async ({ page }) => {
    await openItem(page, "Till 1");
    await page.getByRole("button", { name: "More options" }).click();
    await page.getByRole("switch", { name: "Show weight" }).check();
    expect(await roundedOnScreen(page), "options").toEqual([]);
    await page.getByRole("button", { name: "Close" }).click();
    await sheetsClosed(page);

    await field(page, "€50 quantity").fill("3");
    await field(page, "€2 weight in grams").fill("90");
    await field(page, "Float target (€)").fill("75");
    await page.getByRole("button", { name: /Float breakdown/ }).click();
    expect(await roundedOnScreen(page), "a till").toEqual([]);

    await page.getByRole("button", { name: "Back" }).click();
    expect(await roundedOnScreen(page), "the tills").toEqual([]);

    await page.getByRole("link", { name: "Safes", exact: true }).click();
    await page.getByRole("link", { name: /Office/ }).click();
    await field(page, "€2 rolls").fill("4");
    await field(page, "Other item 1 name").fill("Vouchers");
    expect(await roundedOnScreen(page), "a safe").toEqual([]);

    await page.goto("./#/history");
    await page.getByRole("button", { name: "Show table" }).click();
    expect(await roundedOnScreen(page), "the history").toEqual([]);
  });

  test("in Settings and the sheets opened from it", async ({ page }) => {
    await page.goto("./");
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("button", { name: "Rename Till 1" }).click();
    expect(await roundedOnScreen(page), "settings").toEqual([]);

    await page.getByRole("button", { name: "Delete all data" }).click();
    expect(await roundedOnScreen(page), "a question").toEqual([]);
    await page.getByRole("button", { name: "Cancel" }).click();

    await page.getByRole("button", { name: "Privacy details" }).click();
    expect(await roundedOnScreen(page), "privacy").toEqual([]);
  });

  test.describe("on a first visit", () => {
    test.use({ consent: null });

    test("the statistics question", async ({ page }) => {
      await page.goto("./");
      await expect(page.getByRole("region", { name: "Usage statistics" })).toBeVisible();
      expect(await roundedOnScreen(page)).toEqual([]);
    });
  });
});
