import { expect, press, test } from "./fixtures";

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
  // Enter ends the rename and hands the keyboard back to the pencil, without pressing it.
  await expect(dialog.getByRole("button", { name: "Rename Drive-through" })).toBeFocused();
  await expect(dialog.getByLabel(/^Name of/)).toHaveCount(0);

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

// The tick is a wide target with a small icon in it: both have to work.
for (const [where, position] of [
  ["its middle", undefined],
  ["its edge", { x: 3, y: 3 }],
] as const) {
  test(`the tick ends a rename when pressed at ${where}`, async ({ page, isMobile }) => {
    const dialog = page.getByRole("dialog", { name: "Settings" });
    await press(dialog.getByRole("button", { name: "Rename Till 1" }), isMobile);
    await dialog.getByLabel("Name of Till 1").fill("Front");
    await press(dialog.getByRole("button", { name: "Save", exact: true }), isMobile, position);

    await expect(dialog.getByRole("button", { name: "Rename Front" })).toBeVisible();
    // It stays ended: the press must not land on the pencil that takes the tick's place.
    await page.waitForTimeout(400);
    await expect(dialog.getByLabel(/^Name of/)).toHaveCount(0);
    await expect(dialog.locator(".settings__name").first()).toHaveText("Front");
  });
}

test("Escape gives up a rename and leaves Settings open", async ({ page }) => {
  const dialog = page.getByRole("dialog", { name: "Settings" });
  await dialog.getByRole("button", { name: "Rename Till 1" }).click();
  await dialog.getByLabel("Name of Till 1").fill("Something else");
  await page.keyboard.press("Escape");

  await expect(dialog.getByLabel(/^Name of/)).toHaveCount(0);
  await expect(dialog.locator(".settings__name").first()).toHaveText("Till 1");
  await expect(dialog).toBeVisible();
});

test("switches to Spanish at once and stays there", async ({ page }) => {
  await page.getByRole("combobox", { name: "Language" }).selectOption("es");
  await expect(page.getByRole("heading", { name: "Ajustes" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  // The tills still have their first names, so those follow the language straight away.
  await expect(page.locator(".tile__name").first()).toHaveText("Caja 1");

  await page.reload();
  await expect(page.getByRole("link", { name: "Cajas", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Caja 1/ })).toContainText("0,00 €");

  // Fields write decimals with the comma the amounts beside them use.
  await page.getByRole("link", { name: /Caja 1/ }).click();
  const total = page.locator("#till-50-total");
  await expect(total).toHaveAttribute("placeholder", "Total");
  await total.click();
  await page.keyboard.type("12.5");
  await expect(total).toHaveValue("12,5");
  await page.locator("#till-20-total").focus();
  await expect(total).toHaveValue("12,50");
  await expect(page.getByTestId("total-cash")).toHaveText("12,50 €");
});

test("forces the dark appearance", async ({ page }) => {
  await page.getByText("Dark", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute(
    "content",
    "rgb(0, 0, 0)",
  );

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
