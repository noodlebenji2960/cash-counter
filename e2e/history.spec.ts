import { expect, field, openItem, test } from "./fixtures";

test("says so when there is no history yet", async ({ page }) => {
  await page.goto("./#/tills/till-1/history");
  await expect(page.getByText("No historical data available")).toBeVisible();
});

test("a count shows up in the history", async ({ page }) => {
  await openItem(page, "Till 1");
  await field(page, "€50 quantity").fill("3");
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByRole("button", { name: "View history" }).click();

  await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
  await expect(page.getByRole("slider")).toHaveAttribute("aria-valuetext", /€150\.00/);

  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("heading", { name: "Till 1" })).toBeVisible();
});

test("the chart can be read with the keyboard and as a table", async ({ page }) => {
  // Twelve daily counts, the latest €710.20.
  await page.addInitScript(() => {
    const key = "cash-counter:history";
    if (localStorage.getItem(key)) return;
    const day = 24 * 60 * 60 * 1000;
    const totals = [
      612.4, 655.1, 590, 702.35, 688.9, 731.2, 640.75, 695, 720.6, 668.3, 745.9, 710.2,
    ];
    const entries = totals.map((total, i) => ({
      timestamp: Date.now() - (totals.length - i) * day,
      cashupStates: {
        tills: {
          "till-1": { inputs: { "50": { qty: "1", total: String(total) } }, lastUpdated: 0 },
        },
        safes: {},
        floatAmounts: {},
      },
    }));
    localStorage.setItem(key, JSON.stringify(entries));
  });
  await page.goto("./#/tills/till-1/history");

  const chart = page.getByRole("slider");
  await expect(chart).toHaveAttribute("aria-valuemax", "12");
  await expect(chart).toHaveAttribute("aria-valuetext", /€710\.20/);

  await chart.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(chart).toHaveAttribute("aria-valuetext", /€745\.90/);
  await expect(page.locator(".chart__tooltip")).toContainText("€745.90");

  await page.getByRole("button", { name: "Show table" }).click();
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(13);

  await page.getByRole("combobox", { name: "Show" }).selectOption({ label: "€20" });
  await expect(page.getByRole("figure")).toContainText("€20 in all tills");
});
