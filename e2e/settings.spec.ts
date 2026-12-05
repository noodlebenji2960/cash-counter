import { expect, test } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Settings" }).click();
});

test("adds, renames and removes a till", async ({ page }) => {
  const dialog = page.getByRole("dialog", { name: "Settings" });

  await dialog.getByRole("button", { name: "Add till" }).click();
  await dialog.getByRole("button", { name: "Rename Till 4" }).click();
  await dialog.getByLabel("Name of Till 4").fill("Drive-through");
  await dialog.getByLabel("Name of Till 4").press("Enter");

  await dialog.getByRole("button", { name: "Remove Till 2" }).click();
  await page
    .getByRole("dialog", { name: /Remove “Till 2”/ })
    .getByRole("button", { name: "Remove" })
    .click();
  await dialog.getByRole("button", { name: "Done" }).click();

  await expect(page.getByRole("link", { name: /Drive-through/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Till 2/ })).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("link", { name: /Drive-through/ })).toBeVisible();
});

test("switches to Spanish and stays there", async ({ page }) => {
  await page.getByRole("combobox", { name: "Language" }).selectOption("es");
  await expect(page.getByRole("heading", { name: "Ajustes" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");

  await page.reload();
  await expect(page.getByRole("link", { name: "Cajas", exact: true })).toBeVisible();
  // The tills still have their first-run names, so those follow the language; so do amounts.
  await expect(page.getByRole("link", { name: /Caja 1/ })).toContainText("0,00 €");
});

test("forces the dark appearance", async ({ page }) => {
  await page.getByText("Dark", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(16, 18, 20)");
  await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute(
    "content",
    "rgb(16, 18, 20)",
  );

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
