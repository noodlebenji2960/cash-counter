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
    // Only what is typed and amounts of money can be selected: not labels or headings.
    expect(await userSelect(page.getByTestId("total-cash"))).not.toBe("none");
    expect(await userSelect(page.getByLabel("€50 quantity", { exact: true }))).not.toBe("none");
    expect(await userSelect(page.getByRole("heading", { name: "Till 1" }))).toBe("none");
    expect(await userSelect(page.locator(".dock__total-label"))).toBe("none");
    expect(await userSelect(page.getByRole("tab", { name: "Coins" }))).toBe("none");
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
    // The open one: the list has other sheets waiting, closed, such as a tile's menu.
    const sheet = page.locator("dialog.dialog[open]");
    await expect(sheet).toBeVisible();
    expect(await animationName(sheet)).toBe("turnstile-in");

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
    expect(states).toContain("open:turnstile-out");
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

  test("a breakdown rises from the foot of the screen and goes again", async ({ page }) => {
    await openItem(page, "Till 1");
    await field(page, "€50 quantity").fill("3");
    const toggle = page.getByRole("button", { name: /Float breakdown/ });
    const panel = page.getByRole("region", { name: "Float breakdown" });

    await expect(panel).toHaveCount(0);
    await toggle.click();
    await expect(panel).toBeVisible();
    expect(await animationName(panel)).toBe("rise-in");
    await expect(panel.getByRole("row", { name: /€50 × 2 €100.00/ })).toBeVisible();
    // It fills the screen from just under the header at the top down to the bar it came from,
    // once it has finished rising into place.
    await expect.poll(() => panel.evaluate((element) => element.getAnimations().length)).toBe(0);
    // From just under the header down to the total's band above the buttons.
    const box = (await panel.boundingBox())!;
    const header = (await page.locator(".screen-header").boundingBox())!;
    const foot = (await page.locator(".dock__foot").boundingBox())!;
    expect(Math.abs(box.y - (header.y + header.height))).toBeLessThanOrEqual(1);
    expect(Math.abs(box.y + box.height - foot.y)).toBeLessThanOrEqual(1);
    expect(Math.round(foot.y + foot.height)).toBeGreaterThanOrEqual(
      page.viewportSize()!.height - 40,
    );
    await toggle.click();
    await expect(panel).toHaveCount(0);
  });

  test("the coins and the notes are views side by side that a swipe moves between", async ({
    page,
  }) => {
    await openItem(page, "Till 1");
    const notes = page.getByRole("tab", { name: "Notes" });
    await notes.click();
    await expect(notes).toHaveAttribute("aria-selected", "true");
    await expect(field(page, "€50 quantity")).toBeInViewport();
    await expect(field(page, "€2 quantity")).not.toBeInViewport();

    // Scrolling the strip sideways, as a swipe does, brings the coins back and says so.
    await page.locator(".pivot__strip").evaluate((strip) => strip.scrollTo({ left: 0 }));
    await expect(page.getByRole("tab", { name: "Coins" })).toHaveAttribute("aria-selected", "true");
    await expect(field(page, "€2 quantity")).toBeInViewport();
  });

  test("the history line draws itself", async ({ page }) => {
    await openItem(page, "Till 1");
    await field(page, "€50 quantity").fill("3");
    // A second count, a day earlier, so that there is a line to draw.
    await page.evaluate((key) => {
      type Point = { timestamp: number; pieces: Record<string, number>; others: number };
      const history = JSON.parse(localStorage.getItem(key)!) as {
        tills: Record<string, Point[]>;
        safes: unknown;
      };
      const points = history.tills["till-1"]!;
      const earlier = {
        timestamp: points[0]!.timestamp - 24 * 60 * 60 * 1000,
        pieces: { "5000": 2 },
        others: 0,
      };
      localStorage.setItem(
        key,
        JSON.stringify({ ...history, tills: { "till-1": [earlier, ...points] } }),
      );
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
