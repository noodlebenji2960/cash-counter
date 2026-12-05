import { readFile } from "node:fs/promises";
import { expect, field, openItem, storageKey, test } from "./fixtures";

test(
  "a backup can be saved, and brings everything back into an emptied browser",
  { tag: "@smoke" },
  async ({ page }) => {
    await openItem(page, "Till 1");
    await field(page, "€50 quantity").fill("3");
    await page.getByRole("button", { name: "Back" }).click();

    await page.getByRole("button", { name: "Settings" }).click();
    const settings = page.getByRole("dialog", { name: "Settings" });

    // Save it.
    const downloading = page.waitForEvent("download");
    await settings.getByRole("button", { name: "Save a backup" }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/^cash-counter-\d{4}-\d{2}-\d{2}\.json$/);
    const path = await download.path();
    const backup = JSON.parse(await readFile(path, "utf8")) as {
      app: string;
      schema: number;
      cashup: { tills: Record<string, { rows: Record<string, { qty: number }> }> };
      settings: Record<string, unknown>;
    };
    expect(backup.app).toBe("cash-counter");
    expect(backup.cashup.tills["till-1"]?.rows["5000"]).toEqual({ qty: 3 });
    // The answer about statistics belongs to this device and stays out of the file.
    expect(backup.settings).not.toHaveProperty("analytics");

    // Delete everything.
    await settings.getByRole("button", { name: "Delete all data" }).click();
    await page
      .getByRole("dialog", { name: "Delete all data" })
      .getByRole("button", { name: "Delete all data" })
      .click();
    await expect(page.locator(".tile__total").first()).toHaveText("€0.00");
    await expect(settings).toBeVisible();
    await page.reload();
    await expect(page.getByRole("link", { name: /Till 1/ })).toContainText("€0.00");

    // Bring it back.
    await page.getByRole("button", { name: "Settings" }).click();
    await page.locator('input[type="file"]').setInputFiles(path);
    const question = page.getByRole("dialog", { name: "Restore a backup" });
    await expect(question).toContainText("Replace everything in this browser");
    await question.getByRole("button", { name: "Restore" }).click();
    await expect(settings.getByText("Backup restored.")).toBeVisible();
    await settings.getByRole("button", { name: "Done" }).click();

    await expect(page.getByRole("link", { name: /Till 1/ })).toContainText("€150.00");
    await page.reload();
    await expect(page.getByRole("link", { name: /Till 1/ })).toContainText("€150.00");
  },
);

test("a file that is not a backup is refused, and nothing changes", async ({ page }) => {
  await openItem(page, "Till 1");
  await field(page, "€50 quantity").fill("3");
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Settings" }).click();

  await page.locator('input[type="file"]').setInputFiles({
    name: "holiday.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"photos": 12}'),
  });
  await expect(page.getByText("That file is not a Cash Counter backup.")).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Restore a backup" })).toHaveCount(0);
  await expect(page.locator(".tile__total").first()).toHaveText("€150.00");
});

test("what the first version of the app stored is carried over, and left where it was", async ({
  page,
}) => {
  const old = {
    config: {
      tills: [
        { id: "till-1", name: "Front", defaultFloat: 100 },
        { id: "till-2", name: "Bar", defaultFloat: 100 },
      ],
      safes: [{ id: "safe-1", name: "Office" }],
    },
    cashup: {
      tills: {
        "till-1": {
          inputs: { "50": { qty: "3", total: "150.00" }, "0.5": { qty: "4", total: "2.00" } },
          lastUpdated: 1_800_000_000_000,
        },
      },
      safes: {
        "safe-1": {
          inputs: { "2": { rolls: "4", loose: "" } },
          others: [{ id: "o1", name: "Vouchers", value: "35.5" }],
          lastUpdated: 1_800_000_000_000,
        },
      },
      floatAmounts: { "till-1": 75 },
    },
    history: [
      {
        timestamp: 1_800_000_000_000,
        cashupStates: {
          tills: { "till-1": { inputs: { "50": { qty: "3", total: "150.00" } } } },
          safes: {},
          floatAmounts: {},
        },
      },
    ],
  };
  await page.addInitScript((data) => {
    // Once: the reload further down must find what the app itself has stored since.
    if (localStorage.getItem("cash-counter:config")) return;
    for (const [name, value] of Object.entries(data)) {
      localStorage.setItem(`cash-counter:${name}`, JSON.stringify(value));
    }
  }, old);

  await page.goto("./");
  const front = page.getByRole("link", { name: /Front/ });
  await expect(front).toContainText("€152.00");
  await expect(front).toContainText("Float: €75.00");
  await expect(page.getByRole("link", { name: /Bar/ })).toContainText("€0.00");

  await front.click();
  await expect(field(page, "€50 quantity")).toHaveValue("3");
  await expect(field(page, "€0.50 total")).toHaveValue("2.00");

  await page.goto("./#/safes/safe-1");
  await expect(page.getByTestId("grand-total")).toHaveText("€235.50");

  await page.goto("./#/history");
  await expect(page.getByRole("slider")).toHaveAttribute("aria-valuetext", /€150\.00/);

  // The old keys are untouched, so a copy of the app that has not updated still works.
  const kept = await page.evaluate(() => localStorage.getItem("cash-counter:cashup"));
  expect(JSON.parse(kept!)).toEqual(old.cashup);

  // And it happens once: a count made since is not overwritten on the next visit.
  await page.goto("./#/tills/till-1");
  await field(page, "€50 quantity").fill("5");
  await page.reload();
  await expect(field(page, "€50 quantity")).toHaveValue("5");
});

test("says so when the browser cannot save, and still hands over a backup", async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    };
  });
  await openItem(page, "Till 1");
  await expect(page.getByRole("alert")).toHaveCount(0);

  await field(page, "€50 quantity").fill("3");
  const warning = page.getByRole("alert").filter({ hasText: "Not being saved" });
  await expect(warning).toBeVisible();
  // The count itself goes on working.
  await expect(page.getByTestId("total-cash")).toHaveText("€150.00");

  const downloading = page.waitForEvent("download");
  await warning.getByRole("button", { name: "Save a backup" }).click();
  const backup = JSON.parse(await readFile(await (await downloading).path(), "utf8")) as {
    cashup: { tills: Record<string, { rows: Record<string, { qty: number }> }> };
  };
  expect(backup.cashup.tills["till-1"]?.rows["5000"]).toEqual({ qty: 3 });
});

test("keeps its storage apart from the first version's", async ({ page }) => {
  await openItem(page, "Till 1");
  await field(page, "€50 quantity").fill("3");
  const keys = await page.evaluate(() => Object.keys(localStorage).sort());
  expect(keys).toEqual([storageKey("cashup"), storageKey("history"), storageKey("settings")]);
});
