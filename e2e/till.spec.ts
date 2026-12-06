import {
  expect,
  field,
  openBreakdown,
  openItem,
  press,
  setFloat,
  sheetsClosed,
  test,
} from "./fixtures";

test.describe("counting a till", () => {
  test(
    "counts, splits into float and bank, and remembers it",
    { tag: "@smoke" },
    async ({ page }) => {
      await openItem(page, "Till 1");

      await field(page, "€50 quantity").fill("3");
      await field(page, "€20 quantity").fill("4");
      await field(page, "€2 quantity").fill("12");
      await field(page, "€0.50 total").fill("3,50"); // comma, as on a Spanish keypad

      await expect(field(page, "€50 total")).toHaveValue("150.00");
      await expect(field(page, "€0.50 quantity")).toHaveValue("7");
      await expect(page.getByTestId("total-cash")).toHaveText("€257.50");
      await expect(page.getByTestId("to-bank")).toHaveText("€157.50");

      // 157.50 to bank with a float of 100
      const bank = await openBreakdown(page, "Bank breakdown");
      await expect(bank.getByRole("row", { name: /€50 × 3 €150.00/ })).toBeVisible();
      await expect(page.getByRole("button", { name: /Bank breakdown/ })).toContainText("€157.50");
      await expect(page.getByText(/cannot make a float/)).toBeHidden();

      // The list shows it…
      await page.getByRole("button", { name: "Back" }).click();
      const card = page.getByRole("link", { name: /Till 1/ });
      await expect(card).toContainText("€257.50");
      await expect(card).toContainText("Amount to bank: €157.50");

      // …and it is still there after a reload.
      await page.reload();
      await expect(page.getByRole("link", { name: /Till 1/ })).toContainText("€257.50");
      await page.getByRole("link", { name: /Till 1/ }).click();
      await expect(field(page, "€2 quantity")).toHaveValue("12");
    },
  );

  test("warns when the float cannot be made, and the list agrees with the till", async ({
    page,
  }) => {
    await openItem(page, "Till 1");
    await field(page, "€50 quantity").fill("3");
    await setFloat(page, "75");

    await expect(
      page.getByText(
        "These notes and coins cannot make a float of exactly €75.00. The nearest is €100.00, €25.00 over.",
      ),
    ).toBeVisible();
    await expect(page.getByTestId("to-bank")).toHaveText("€50.00");

    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByRole("link", { name: /Till 1/ })).toContainText(
      "Amount to bank: €50.00",
    );
  });

  test("finds the float that banking the largest notes first would miss", async ({ page }) => {
    await openItem(page, "Till 1");
    // 160 with a float of 100: keep the two 50s, bank the three 20s.
    await field(page, "€50 quantity").fill("2");
    await field(page, "€20 quantity").fill("3");

    await expect(page.getByText(/cannot make a float/)).toBeHidden();
    await expect(page.getByTestId("to-bank")).toHaveText("€60.00");
    await expect(
      (await openBreakdown(page, "Bank breakdown")).getByRole("row", { name: /€20 × 3 €60.00/ }),
    ).toBeVisible();
  });

  test("a till still below its float is short, not wrong", async ({ page }) => {
    await openItem(page, "Till 1");
    await expect(page.getByText(/short of the float/)).toBeHidden();
    await field(page, "€50 quantity").fill("1");
    // A warning sign on the float's button, and the words at the top of its list.
    await expect(page.locator(".dock__alert")).toBeVisible();
    await expect(
      (await openBreakdown(page, "Float breakdown")).getByText("€50.00 short of the float"),
    ).toBeVisible();
    await expect(page.getByText(/cannot make a float/)).toBeHidden();
  });

  test("a total that cannot be is explained, once the typing is over", async ({ page }) => {
    await openItem(page, "Till 1");
    const total = field(page, "€2 total");

    // 5.00 in 2-euro coins. Typing it raises nothing: it may be on its way to 50.
    await total.click();
    await page.keyboard.type("5");
    await expect(total).not.toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("alert")).toHaveCount(0);

    await page.keyboard.press("Enter");
    await expect(total).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("alert")).toHaveText(
      "This total is not a whole number of €2 coins.",
    );
    // Every figure on the screen agrees on what was counted: two coins.
    await expect(field(page, "€2 quantity")).toHaveValue("2");
    await expect(page.getByTestId("total-cash")).toHaveText("€4.00");

    await total.fill("6");
    await field(page, "€1 total").focus();
    await expect(total).toHaveValue("6.00");
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("Enter moves down the column", async ({ page }) => {
    await openItem(page, "Till 1");
    await field(page, "€200 quantity").focus();
    await page.keyboard.type("2");
    await page.keyboard.press("Enter");
    await expect(field(page, "€100 quantity")).toBeFocused();
    await page.keyboard.type("3");
    await page.keyboard.press("Enter");
    await expect(field(page, "€50 quantity")).toBeFocused();
    await expect(page.getByTestId("total-cash")).toHaveText("€700.00");
  });

  test("pressing a filled field selects it, so typing replaces the figure", async ({
    page,
    isMobile,
  }) => {
    await openItem(page, "Till 1");
    const quantity = field(page, "€50 quantity");
    await quantity.fill("12");
    await field(page, "€20 quantity").focus();

    await press(quantity, isMobile);
    await expect
      .poll(() =>
        quantity.evaluate((input: HTMLInputElement) => [input.selectionStart, input.selectionEnd]),
      )
      .toEqual([0, 2]);
    await page.keyboard.type("7");
    await expect(quantity).toHaveValue("7");
  });

  test("counts coins by weight, to the nearest coin", async ({ page }) => {
    await openItem(page, "Till 1");
    await page.getByRole("button", { name: "More options" }).click();
    await page.getByRole("switch", { name: "Show weight" }).check();
    await page.getByRole("button", { name: "Close" }).click();
    await sheetsClosed(page);

    await field(page, "€2 weight in grams").fill("85");
    await expect(field(page, "€2 quantity")).toHaveValue("10");
    await expect(field(page, "€2 total")).toHaveValue("20.00");
    // Notes are not weighed: their view has no weight column.
    await expect(field(page, "€50 weight in grams")).toHaveCount(0);

    // Seven 20c coins weigh 40.18 g; a scale that shows 40.1 still means seven.
    await field(page, "€0.20 weight in grams").fill("40.1");
    await expect(field(page, "€0.20 quantity")).toHaveValue("7");

    // 90 g of 2-euro coins is between ten and eleven: the row asks for another look.
    await field(page, "€2 weight in grams").fill("90");
    await field(page, "€1 quantity").focus();
    await expect(page.getByRole("alert")).toHaveText(
      "This weight is between 10 and 11 coins. Weigh again, or type the quantity.",
    );
  });

  test("clears only after confirming, and the count stays in the history", async ({ page }) => {
    await openItem(page, "Till 1");
    await field(page, "€50 quantity").fill("3");

    await page.getByRole("button", { name: "More options" }).click();
    await page
      .getByRole("dialog", { name: "More options" })
      .getByRole("button", { name: "Clear all" })
      .click();
    const question = page.getByRole("dialog", { name: "Clear all" });
    await expect(question).toContainText("Clear what has been counted?");
    await question.getByRole("button", { name: "Cancel" }).click();
    await expect(field(page, "€50 quantity")).toHaveValue("3");
    await sheetsClosed(page);

    await page.getByRole("button", { name: "More options" }).click();
    await page
      .getByRole("dialog", { name: "More options" })
      .getByRole("button", { name: "Clear all" })
      .click();
    await question.getByRole("button", { name: "Only Till 1" }).click();
    await expect(field(page, "€50 quantity")).toHaveValue("");
    await expect(page.getByTestId("total-cash")).toHaveText("€0.00");
    await sheetsClosed(page);

    await page.getByRole("button", { name: "More options" }).click();
    await page.getByRole("button", { name: "View history" }).click();
    await expect(page.getByRole("slider")).toHaveAttribute("aria-valuetext", /€150\.00/);
  });
});

test.describe("the total while counting", () => {
  test("is named after the till, on a band of its own above the buttons", async ({ page }) => {
    await openItem(page, "Till 2");
    await field(page, "€50 quantity").fill("2");
    await expect(page.locator(".dock__total")).toHaveText(/^Till 2 total\s*€100\.00$/);
    const band = (await page.locator(".dock__total").boundingBox())!;
    const buttons = (await page.locator(".dock__bar").boundingBox())!;
    expect(Math.round(band.y + band.height)).toBeLessThanOrEqual(Math.round(buttons.y) + 1);
  });

  test("the views fill the screen from their names down to the total", async ({ page }) => {
    await openItem(page, "Till 1");
    const strip = (await page.locator(".pivot__strip").boundingBox())!;
    const names = (await page.getByRole("tablist", { name: "Denomination" }).boundingBox())!;
    const foot = (await page.locator(".dock__foot").boundingBox())!;
    // The names of the views sit over them, and a swipe works anywhere down to the total…
    expect(strip.y).toBeGreaterThanOrEqual(names.y + names.height - 1);
    expect(strip.y + strip.height).toBeGreaterThanOrEqual(foot.y - 24);
    // …and the rows start just under the names, as on a Windows phone: any room to spare is
    // at the foot, not between the names and what they name.
    const first = (await field(page, "€2 quantity").boundingBox())!;
    expect(first.y - (names.y + names.height)).toBeLessThan(24);
  });

  test("stays in view however far down the rows are", async ({ page }) => {
    await openItem(page, "Till 1");
    await field(page, "€50 quantity").fill("3");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(page.getByTestId("total-cash")).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId("total-cash")).toHaveText("€150.00");
  });

  test("never hides the field being typed in under the summary or the dock", async ({
    page,
    isMobile,
  }) => {
    await page.setViewportSize({ width: isMobile ? 412 : 1280, height: 600 });
    await openItem(page, "Till 1");
    await page.getByRole("button", { name: "More options" }).click();
    await page.getByRole("switch", { name: "Enable auto scroll" }).check();
    await page.getByRole("button", { name: "Close" }).click();
    await sheetsClosed(page);
    await page.getByRole("tab", { name: "Coins" }).click();

    const summary = page.locator(".screen-header");
    const dock = page.locator(".dock__foot");
    for (const label of ["€0.01 quantity", "€2 quantity", "€0.05 total"]) {
      const input = field(page, label);
      await press(input, isMobile);
      await expect
        .poll(
          async () => {
            const top = (await summary.boundingBox())!;
            const bottom = (await dock.boundingBox())!;
            const box = (await input.boundingBox())!;
            return box.y >= top.y + top.height - 1 && box.y + box.height <= bottom.y + 1;
          },
          { message: `${label} is in the clear` },
        )
        .toBe(true);
    }
  });
});

test.describe("moving around", () => {
  test("the browser's Back button leads from a till to the list", async ({ page }) => {
    await openItem(page, "Till 2");
    await expect(page.getByRole("heading", { name: "Till 2" })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("heading", { name: "Cash Counter" })).toBeVisible();
  });

  test("a till's address opens that till directly", async ({ page }) => {
    await page.goto("./#/tills/till-3");
    await expect(page.getByRole("heading", { name: "Till 3" })).toBeVisible();
    // Opened directly, there is no screen to go back to: Back still leads to the list.
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByRole("link", { name: /Till 1/ })).toBeVisible();
  });

  test("an address that was cut off or mistyped opens the list instead of failing", async ({
    page,
  }) => {
    await page.goto("./#/tills/50%");
    await expect(page.getByRole("link", { name: /Till 1/ })).toBeVisible();
  });

  test("keyboard focus follows to the new screen and back to the tile", async ({ page }) => {
    await page.goto("./");
    await page.getByRole("link", { name: /Till 2/ }).click();
    await expect(page.getByRole("heading", { name: "Till 2" })).toBeFocused();
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByRole("link", { name: /Till 2/ })).toBeFocused();
  });
});
