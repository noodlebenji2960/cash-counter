import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, field, openBreakdown, openItem, setFloat, test } from "./fixtures";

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
      await field(page, "€5 total").fill("3"); // less than one note
      await field(page, "€2 weight in grams").fill("90"); // between ten and eleven coins
      await setFloat(page, "75");
      // Both rows now say what is wrong with them, and the float cannot be made.
      await expect(page.getByRole("alert")).toHaveCount(2);
      await expect(page.getByText(/cannot make a float/)).toBeVisible();
      await openBreakdown(page, "Float breakdown");
      await expectAccessible(page);

      // The float being changed.
      await page.getByRole("button", { name: /^Float .*: change$/ }).click();
      await expect(page.getByRole("dialog", { name: "Float" })).toBeVisible();
      await expectAccessible(page);
    });

    test("a till that is short of its float", async ({ page }) => {
      await openItem(page, "Till 1");
      await field(page, "€50 quantity").fill("1");
      await expect(page.getByText(/short of the float/)).toBeVisible();
      await expectAccessible(page);
    });

    test("counting a safe, and its totals", async ({ page }) => {
      await openItem(page, "Safe 1", "Safes");
      await field(page, "€2 rolls").fill("4");
      await field(page, "Other item 1 name").fill("Vouchers");
      await expectAccessible(page);
      await openBreakdown(page, "Totals");
      await expectAccessible(page);
    });

    test("settings, a rename, a refused file and a confirmation", async ({ page }) => {
      await page.goto("./");
      await page.getByRole("button", { name: "Settings" }).click();
      await expectAccessible(page);

      await page.getByRole("button", { name: "Rename Till 1" }).click();
      await page.locator('input[type="file"]').setInputFiles({
        name: "other.json",
        mimeType: "application/json",
        buffer: Buffer.from("{}"),
      });
      await expect(page.getByText("That file is not a Cash Counter backup.")).toBeVisible();
      await expectAccessible(page);

      await page.getByRole("button", { name: "Remove Till 2" }).click();
      await expectAccessible(page);
    });

    test("history chart and table", async ({ page }) => {
      await openItem(page, "Till 1");
      await field(page, "€50 quantity").fill("3");
      await page.getByRole("button", { name: "Back" }).click();
      await page.getByRole("link", { name: "History" }).click();
      await page.getByRole("button", { name: "Show table" }).click();
      await expectAccessible(page);

      // And the line that has nothing on it yet.
      await page.getByRole("combobox", { name: "Show" }).selectOption("safes");
      await expect(page.getByText("No historical data available")).toBeVisible();
      await expectAccessible(page);
    });

    test("the warning that nothing is being saved", async ({ page }) => {
      await page.addInitScript(() => {
        Storage.prototype.setItem = () => {
          throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
        };
      });
      await openItem(page, "Till 1");
      await field(page, "€50 quantity").fill("3");
      await expect(page.getByRole("alert")).toContainText("Not being saved");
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
