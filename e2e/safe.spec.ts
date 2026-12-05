import { expect, field, openItem, test } from "./fixtures";

test("counts a safe: rolls, loose and other items", async ({ page }) => {
  await openItem(page, "Office", "Safe");

  await field(page, "€2 rolls").fill("4"); // €200
  await field(page, "€0.50 loose").fill("13"); // €6.50
  await field(page, "€20 loose").fill("15"); // €300
  await field(page, "Other item 1 name").fill("Vouchers");
  await field(page, "Other item 1 value").fill("35.5");

  await expect(page.getByRole("row", { name: /€2 .*€200.00/ })).toBeVisible();
  await expect(page.getByTestId("grand-total")).toHaveText("€542.00");
  await expect(field(page, "Other item 2 name")).toHaveValue("");

  await page.reload();
  await expect(page.getByTestId("grand-total")).toHaveText("€542.00");
  await expect(field(page, "Other item 1 name")).toHaveValue("Vouchers");

  // Remove the other item, then clear the rest.
  await page.getByRole("button", { name: "Remove Vouchers" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByTestId("grand-total")).toHaveText("€506.50");

  await page.getByRole("button", { name: "Clear all" }).last().click();
  await page.getByRole("dialog").getByRole("button", { name: "Clear all" }).click();
  await expect(page.getByTestId("grand-total")).toHaveText("€0.00");
});
