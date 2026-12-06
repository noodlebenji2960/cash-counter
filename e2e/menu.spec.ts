import { expect, test } from "./fixtures";

test("holding a finger on a tile opens its menu, and the till stays shut", async ({ page }) => {
  await page.goto("./");
  const tile = page.getByRole("link", { name: /Till 2/ });
  const box = (await tile.boundingBox())!;
  const at = { clientX: box.x + 20, clientY: box.y + 20, pointerType: "touch", isPrimary: true };
  await tile.dispatchEvent("pointerdown", at);
  await expect(page.getByRole("dialog", { name: "Till 2" })).toBeVisible();
  await tile.dispatchEvent("pointerup", at);
  await expect(page).toHaveURL(/#\/$|\/$/);
});

test("a right click opens the menu, which leads to the history and removes", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("link", { name: /Till 1/ }).click({ button: "right" });
  const menu = page.getByRole("dialog", { name: "Till 1" });
  await menu.getByRole("button", { name: "View history" }).click();
  await expect(page).toHaveURL(/#\/history\/tills\/till-1$/);

  await page.goBack();
  await page.getByRole("link", { name: /Till 3/ }).click({ button: "right" });
  await page
    .getByRole("dialog", { name: "Till 3" })
    .getByRole("button", { name: "Remove" })
    .click();
  await page
    .getByRole("dialog", { name: /Remove “Till 3”/ })
    .getByRole("button", { name: "Remove" })
    .click();
  await expect(page.getByRole("link", { name: /Till 3/ })).toHaveCount(0);
});
