import { expect, field, openItem, test } from "./fixtures";

test.describe("counting a till", () => {
  test("counts, splits into float and bank, and remembers it", async ({ page }) => {
    await openItem(page, "Till 1");

    await field(page, "€50 quantity").fill("3");
    await field(page, "€20 quantity").fill("4");
    await field(page, "€2 quantity").fill("12");
    await field(page, "€0.50 total").fill("3,50"); // comma, as on a Spanish keypad

    await expect(field(page, "€50 total")).toHaveValue("150.00");
    await expect(field(page, "€0.50 quantity")).toHaveValue("7");
    await expect(page.getByTestId("total-cash")).toHaveText("€257.50");

    // €157.50 to bank with a float of €100
    const bank = page.getByRole("table");
    await expect(bank.getByRole("row", { name: /€50 × 3 €150.00/ })).toBeVisible();
    await expect(bank.getByRole("row", { name: /Total €157.50/ })).toBeVisible();
    await expect(page.getByText(/Cannot build an exact float/)).toBeHidden();

    // The list shows it…
    await page.getByRole("button", { name: "Back" }).click();
    const card = page.getByRole("link", { name: /Till 1/ });
    await expect(card).toContainText("€257.50");
    await expect(card).toContainText("Amount to bank: €157.50");

    // …and it is still there after a reload.
    await page.reload();
    await expect(page.getByRole("link", { name: /Till 1/ })).toContainText("€257.50");
    await page.getByRole("link", { name: /Till 1/ }).click();
    await expect(field(page, "€2 quantity")).toHaveValue("12");
  });

  test("warns when the float cannot be made exactly", async ({ page }) => {
    await openItem(page, "Till 1");
    await field(page, "€50 quantity").fill("3");
    await field(page, "Float target (€)").fill("75");
    await expect(page.getByText(/Cannot build an exact float of €75.00/)).toBeVisible();
  });

  test("Enter walks through the fields", async ({ page }) => {
    await openItem(page, "Till 1");
    await field(page, "€200 quantity").focus();
    await page.keyboard.press("Enter");
    await expect(field(page, "€200 total")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(field(page, "€100 quantity")).toBeFocused();
  });

  test("counts coins by weight", async ({ page }) => {
    await openItem(page, "Till 1");
    await page.getByRole("button", { name: "More options" }).click();
    await page.getByRole("switch", { name: "Show weight" }).check();
    await page.getByRole("button", { name: "Close" }).click();
    // The sheet slides away first; until then the page behind it cannot be typed in.
    await expect(page.getByRole("dialog")).toBeHidden();

    await field(page, "€2 weight in grams").fill("85");
    await expect(field(page, "€2 quantity")).toHaveValue("10");
    await expect(field(page, "€2 total")).toHaveValue("20.00");
    await expect(field(page, "€50 weight in grams")).toBeDisabled();
  });

  test("clears only after confirming", async ({ page }) => {
    await openItem(page, "Till 1");
    await field(page, "€50 quantity").fill("3");

    await page.getByRole("button", { name: "Clear all" }).click();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(field(page, "€50 quantity")).toHaveValue("3");

    await page.getByRole("button", { name: "Clear all" }).click();
    await page.getByRole("button", { name: "Yes" }).click();
    await expect(field(page, "€50 quantity")).toHaveValue("");
    await expect(page.getByTestId("total-cash")).toHaveText("€0.00");
  });
});

test.describe("moving around", () => {
  test("the browser's Back button leads from a till to the list", async ({ page }) => {
    await openItem(page, "Till 2");
    await expect(page.getByRole("heading", { name: "Till 2" })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("heading", { name: "Cash Counter" })).toBeVisible();
  });

  test("a till's address opens that till directly", async ({ page }) => {
    await page.goto("./#/tills/till-3");
    await expect(page.getByRole("heading", { name: "Till 3" })).toBeVisible();
    // Opened directly, there is no screen to go back to: Back still leads to the list.
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByRole("link", { name: /Till 1/ })).toBeVisible();
  });
});
