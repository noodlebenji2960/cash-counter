import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, field, openItem, test } from "./fixtures";

/** No accessibility violations that axe can detect (WCAG 2.2 A and AA). */
async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
  ).toEqual([]);
}

// The markup and colours are the same in every browser: one engine is enough here.
test.skip(({ browserName }) => browserName !== "chromium", "axe runs in Chromium only");

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`accessibility, ${colorScheme}`, () => {
    // Without motion, so that nothing is measured half-way through a fade.
    test.use({ colorScheme, reducedMotion: "reduce" });

    test("list of tills", async ({ page }) => {
      await page.goto("./");
      await expectAccessible(page);
    });

    test("counting a till, with weights and a float that does not work out", async ({ page }) => {
      await openItem(page, "Till 1");
      await page.getByRole("button", { name: "More options" }).click();
      await page.getByRole("switch", { name: "Show weight" }).check();
      await expectAccessible(page); // the options sheet
      await page.getByRole("button", { name: "Close" }).click();

      await field(page, "€50 quantity").fill("3");
      await field(page, "€5 total").fill("3"); // invalid: less than one note
      await field(page, "Float target (€)").fill("75");
      await page.getByRole("button", { name: /Float breakdown/ }).click();
      await expectAccessible(page);
    });

    test("counting a safe", async ({ page }) => {
      await openItem(page, "Office", "Safe");
      await field(page, "€2 rolls").fill("4");
      await field(page, "Other item 1 name").fill("Vouchers");
      await expectAccessible(page);
    });

    test("settings and a confirmation", async ({ page }) => {
      await page.goto("./");
      await page.getByRole("button", { name: "Settings" }).click();
      await expectAccessible(page);
      await page.getByRole("button", { name: "Remove Till 2" }).click();
      await expectAccessible(page);
    });

    test("history chart and table", async ({ page }) => {
      await openItem(page, "Till 1");
      await field(page, "€50 quantity").fill("3");
      await page.getByRole("button", { name: "More options" }).click();
      await page.getByRole("button", { name: "View history" }).click();
      await page.getByRole("button", { name: "Show table" }).click();
      await expectAccessible(page);
    });

    test.describe("first visit", () => {
      test.use({ consent: null });

      test("statistics question and privacy notice", async ({ page }) => {
        await page.goto("./");
        await expectAccessible(page);
        await page.getByRole("button", { name: "Privacy details" }).click();
        await expectAccessible(page);
      });
    });
  });
}
