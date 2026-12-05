import { expect, field, openItem, setFloat, sheetsClosed, storageKey, test } from "./fixtures";

test("says so when there is no history yet", async ({ page }) => {
  await page.goto("./#/history");
  await expect(page.getByText("No historical data available")).toBeVisible();
});

test(
  "is reached from the list, shows a count, and leads back",
  { tag: "@smoke" },
  async ({ page }) => {
    await openItem(page, "Till 1");
    await field(page, "€50 quantity").fill("3");
    await page.getByRole("button", { name: "Back" }).click();

    await page.getByRole("link", { name: "History" }).click();
    await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
    await expect(page.getByRole("slider")).toHaveAttribute("aria-valuetext", /€150\.00/);

    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByRole("link", { name: /Till 1/ })).toBeVisible();
  },
);

test("counting is what makes history: floats and safes do not add points to a till", async ({
  page,
}) => {
  await openItem(page, "Till 1");
  await field(page, "€50 quantity").fill("3");
  await setFloat(page, "150");
  await page.goto("./#/safes/safe-1");
  await field(page, "€2 rolls").fill("3"); // 150.00

  await page.goto("./#/history");
  await expect(page.getByRole("slider")).toHaveAttribute("aria-valuemax", "1");

  // The safes have a line of their own.
  await page.getByRole("combobox", { name: "Show" }).selectOption("safes");
  await expect(page.getByRole("figure")).toContainText("Total in each safe");
  await expect(page.getByRole("slider")).toHaveAttribute("aria-valuetext", /Safe 1 €150\.00/);
});

test("opens on a safe's own history when it is reached from it", async ({ page }) => {
  await openItem(page, "Safe 1", "Safes");
  await field(page, "€2 rolls").fill("1");
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByRole("button", { name: "View history" }).click();
  await sheetsClosed(page);

  await expect(page.getByRole("combobox", { name: "Show" })).toHaveValue("safes:safe-1");
  const coins = page.getByRole("tabpanel", { name: "Coins" });
  await expect(coins.getByRole("figure")).toContainText("Coins in Safe 1");
  // One line for the one coin counted: a roll of 25 two-euro coins.
  await expect(coins.getByRole("slider")).toHaveAttribute("aria-valuetext", /€2 €50\.00/);
});

test("draws a line for each till, and one for each denomination of a till", async ({ page }) => {
  await openItem(page, "Till 1");
  await field(page, "€50 quantity").fill("3");
  await field(page, "€2 quantity").fill("10");
  await page.goto("./#/tills/till-2");
  await field(page, "€20 quantity").fill("4");

  await page.goto("./#/history");
  const legend = page.getByRole("figure").getByRole("listitem");
  await expect(legend).toHaveText(["Till 1€170.00", "Till 2€80.00"]);

  await page.getByRole("combobox", { name: "Show" }).selectOption({ label: "Till 1" });
  const coins = page.getByRole("tabpanel", { name: "Coins" });
  await expect(coins.getByRole("figure")).toContainText("Coins in Till 1");
  await expect(coins.getByRole("slider")).toHaveAttribute("aria-valuetext", /€2 €20\.00/);
  await page.getByRole("tab", { name: "Notes" }).click();
  await expect(page.getByRole("tabpanel", { name: "Notes" }).getByRole("slider")).toHaveAttribute(
    "aria-valuetext",
    /€50 €150\.00/,
  );
});

test("the chart can be read with the keyboard and as a table", async ({ page }) => {
  // Twelve daily counts in 1c pieces, the latest 710.20.
  await page.addInitScript((key) => {
    if (localStorage.getItem(key)) return;
    const day = 24 * 60 * 60 * 1000;
    const totals = [
      61240, 65510, 59000, 70235, 68890, 73120, 64075, 69500, 72060, 66830, 74590, 71020,
    ];
    const points = totals.map((cents, i) => ({
      timestamp: Date.now() - (totals.length - i) * day,
      pieces: { "1": cents },
      others: 0,
    }));
    localStorage.setItem(key, JSON.stringify({ tills: { "till-1": points }, safes: {} }));
  }, storageKey("history"));
  await page.goto("./#/history");

  const chart = page.getByRole("slider");
  await expect(chart).toHaveAttribute("aria-valuemax", "12");
  await expect(chart).toHaveAttribute("aria-valuetext", /€710\.20/);

  await chart.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(chart).toHaveAttribute("aria-valuetext", /€745\.90/);
  await expect(page.locator(".chart__tooltip")).toContainText("€745.90");

  await page.getByRole("button", { name: "Show table" }).click();
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(13);

  // The same till's coins: all of it was in one-cent coins.
  await page.getByRole("combobox", { name: "Show" }).selectOption({ label: "Till 1" });
  await expect(
    page.getByRole("tabpanel", { name: "Coins" }).getByRole("figure").getByRole("listitem"),
  ).toHaveCount(0);
  await expect(page.getByRole("tabpanel", { name: "Coins" }).getByRole("slider")).toHaveAttribute(
    "aria-valuetext",
    /€0\.01 €710\.20/,
  );
});

test("an address from the first version still opens that till's history", async ({ page }) => {
  await page.goto("./#/tills/till-1/history");
  await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Show" })).toHaveValue("tills:till-1");
});
