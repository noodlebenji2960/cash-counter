import { expect, openItem, test } from "./fixtures";

test(
  "the footer credits the author and links to their GitHub profile",
  { tag: "@smoke" },
  async ({ page }) => {
    await page.goto("./");
    const footer = page.getByRole("contentinfo");
    await expect(footer).toContainText("Made by");

    const link = footer.getByRole("link");
    await expect(link).not.toBeEmpty();
    await expect(link).toHaveAttribute("href", /^https:\/\/github\.com\/[\w-]+$/);
  },
);

test("it is there on the lists and the history, not under a count's buttons", async ({ page }) => {
  await openItem(page, "Till 1");
  await expect(page.getByRole("contentinfo")).toHaveCount(0);

  await page.getByRole("button", { name: "More options" }).click();
  await page.getByRole("button", { name: "View history" }).click();
  await expect(page.getByRole("contentinfo")).toContainText("Made by");
});
