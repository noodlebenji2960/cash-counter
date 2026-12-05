import type { Locator } from "@playwright/test";
import { expect, field, openItem, storageKey, test } from "./fixtures";

/** user-select as the browser applies it (WebKit still reports it under its prefix). */
const userSelect = (locator: Locator) =>
  locator.evaluate((element) => {
    const style = getComputedStyle(element);
    return style.userSelect || style.getPropertyValue("-webkit-user-select");
  });

const animationName = (locator: Locator) =>
  locator.evaluate((element) => getComputedStyle(element).animationName);

test.describe("pressing things", () => {
  test("no button's label can be selected like text", async ({ page }) => {
    await page.goto("./");
    // Tabs, cards and the settings button on the list…
    expect(await userSelect(page.getByRole("link", { name: "Safes", exact: true }))).toBe("none");
    expect(await userSelect(page.getByRole("link", { name: /Till 1/ }))).toBe("none");
    expect(await userSelect(page.getByRole("link", { name: "History" }))).toBe("none");
    expect(await userSelect(page.getByRole("button", { name: "Settings" }))).toBe("none");

    // …every control in Settings…
    await page.getByRole("button", { name: "Settings" }).click();
    const settings = page.getByRole("dialog", { name: "Settings" });
    for (const control of await settings.getByRole("button").all()) {
      expect(await userSelect(control)).toBe("none");
    }
    expect(await userSelect(settings.getByText("Dark", { exact: true }))).toBe("none");
    expect(await userSelect(settings.getByRole("combobox", { name: "Language" }))).toBe("none");
    await settings.getByRole("button", { name: "Done" }).click();

    // …and every button while counting.
    await page.getByRole("link", { name: /Till 1/ }).click();
    for (const control of await page.getByRole("button").all()) {
      expect(await userSelect(control)).toBe("none");
    }
    // What is read rather than pressed stays selectable.
    expect(await userSelect(page.getByTestId("total-cash"))).not.toBe("none");
  });
});

test.describe("movement", () => {
  test("a screen slides in from the side it was reached from", async ({ page }) => {
    await page.goto("./");
    await page.getByRole("link", { name: /Till 1/ }).click();
    const screen = page.locator(".screen");
    await expect(screen).toHaveAttribute("data-nav", "forward");
    expect(await animationName(screen)).toBe("screen-in");

    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.locator(".screen")).toHaveAttribute("data-nav", "back");

    await page.getByRole("link", { name: "Safes", exact: true }).click();
    await expect(page.locator(".screen")).toHaveAttribute("data-nav", "tab");
  });

  test("a sheet slides away before it closes", async ({ page }) => {
    await page.goto("./");
    await page.getByRole("button", { name: "Settings" }).click();
    const sheet = page.locator("dialog.dialog").first();
    await expect(sheet).toBeVisible();
    expect(await animationName(sheet)).toBe("sheet-in");

    // Note every state the sheet passes through: the exit is over in a fifth of a second.
    await sheet.evaluate((element) => {
      const states: string[] = [];
      (window as unknown as { sheetStates: string[] }).sheetStates = states;
      new MutationObserver(() => {
        const open = element.hasAttribute("open") ? "open" : "closed";
        states.push(`${open}:${getComputedStyle(element).animationName}`);
      }).observe(element, { attributes: true });
    });

    await page.getByRole("button", { name: "Done" }).click();
    await expect(sheet).toBeHidden();

    const states = await page.evaluate(
      () => (window as unknown as { sheetStates: string[] }).sheetStates,
    );
    // Still open while its exit plays, and only then closed.
    expect(states).toContain("open:sheet-out");
    expect(states.at(-1)).toMatch(/^closed:/);
  });

  test("a total that changes pops; one that has not changed stays still", async ({ page }) => {
    await openItem(page, "Till 1");
    const total = page.getByTestId("total-cash");
    await expect(total).not.toHaveClass(/amount--changed/);
    await field(page, "€50 quantity").fill("3");
    await expect(total).toHaveClass(/amount--changed/);
    await expect(total).toHaveText("€150.00");
  });

  test("a breakdown unfolds and folds", async ({ page }) => {
    await openItem(page, "Till 1");
    await field(page, "€50 quantity").fill("3");
    const toggle = page.getByRole("button", { name: /Float breakdown/ });
    const body = page.locator(".breakdown__body").first();

    await expect(body).toBeHidden();
    await toggle.click();
    await expect(body).toBeVisible();
    await expect(body.getByRole("row", { name: /Total €100.00/ })).toBeVisible();
    await toggle.click();
    await expect(body).toBeHidden();
  });

  test("the history line draws itself", async ({ page }) => {
    await openItem(page, "Till 1");
    await field(page, "€50 quantity").fill("3");
    // A second count, a day earlier, so that there is a line to draw.
    await page.evaluate((key) => {
      const history = JSON.parse(localStorage.getItem(key)!) as {
        tills: { timestamp: number; pieces: Record<string, number> }[];
        safes: unknown[];
      };
      const first = history.tills[0]!;
      const earlier = { timestamp: first.timestamp - 24 * 60 * 60 * 1000, pieces: { "5000": 2 } };
      localStorage.setItem(key, JSON.stringify({ ...history, tills: [earlier, ...history.tills] }));
    }, storageKey("history"));
    await page.reload();
    await page.getByRole("button", { name: "More options" }).click();
    await page.getByRole("button", { name: "View history" }).click();
    expect(await animationName(page.locator(".chart__line"))).toBe("chart-draw");
  });
});

test.describe("for people who asked their device for less motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("nothing slides, and sheets close at once", async ({ page }) => {
    await page.goto("./");
    await page.getByRole("link", { name: /Till 1/ }).click();
    const duration = await page
      .locator(".screen")
      .evaluate((element) => parseFloat(getComputedStyle(element).animationDuration));
    expect(duration).toBeLessThan(0.001); // seconds

    await page.getByRole("button", { name: "More options" }).click();
    const sheet = page.getByRole("dialog", { name: "More options" });
    await expect(sheet).toBeVisible();
    await page.getByRole("button", { name: "Close" }).click();
    await expect(sheet).toBeHidden();
    await expect(page.locator(".dialog--leaving")).toHaveCount(0);
  });
});
