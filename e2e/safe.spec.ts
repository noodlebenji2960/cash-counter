import { expect, field, openItem, test } from "./fixtures";

test("counts a safe: rolls, loose and other items", async ({ page }) => {
  await openItem(page, "Safe 1", "Safes");

  await field(page, "€2 rolls").fill("4"); // 200.00
  await field(page, "€0.50 loose").fill("13"); // 6.50
  await field(page, "€20 loose").fill("15"); // 300.00
  await field(page, "Other item 1 name").fill("Vouchers");
  await field(page, "Other item 1 value").fill("35.5");

  await expect(
    field(page, "€2 rolls").locator("xpath=ancestor::div[contains(@class, 'row')][1]"),
  ).toContainText("€200.00");
  await expect(page.getByTestId("grand-total")).toHaveText("€542.00");
  await expect(field(page, "Other item 2 name")).toHaveValue("");

  await page.reload();
  await expect(page.getByTestId("grand-total")).toHaveText("€542.00");
  await expect(field(page, "Other item 1 name")).toHaveValue("Vouchers");
  await expect(field(page, "Other item 1 value")).toHaveValue("35.50");

  // Remove the other item, then clear the rest.
  await page.getByRole("button", { name: "Remove Vouchers" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByTestId("grand-total")).toHaveText("€506.50");

  await page.getByRole("button", { name: "More options" }).click();
  await page
    .getByRole("dialog", { name: "More options" })
    .getByRole("button", { name: "Clear all" })
    .click();
  await page.getByRole("dialog").getByRole("button", { name: "All safes" }).click();
  await expect(page.getByTestId("grand-total")).toHaveText("€0.00");
});

test("shows how many coins a roll holds without hovering", async ({ page }) => {
  await openItem(page, "Safe 1", "Safes");
  await expect(page.locator("#safe-200-roll")).toContainText("× 25");
  await expect(page.locator("#safe-200-roll")).toBeVisible();
  await expect(page.locator("#safe-1-roll")).toContainText("× 50");
});

test("Enter moves down the rolls, then down the loose pieces", async ({ page }) => {
  await openItem(page, "Safe 1", "Safes");
  await field(page, "€2 rolls").focus();
  await page.keyboard.type("4");
  await page.keyboard.press("Enter");
  await expect(field(page, "€1 rolls")).toBeFocused();

  // From the last coin it carries on into the notes, which come into view.
  await field(page, "€0.01 loose").focus();
  await page.keyboard.press("Enter");
  await expect(field(page, "€200 loose")).toBeFocused();
  await expect(page.getByRole("tab", { name: "Notes" })).toHaveAttribute("aria-selected", "true");
});
