import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "./App";
import { setFloat, setSafeRow, setTillRow } from "./state/actions";
import { createBackup } from "./state/backup";
import { cashupStore, configStore, historyStore, settingsStore } from "./state/stores";
import { syncSettingsToPage } from "./state/theme";

/** Renders the app and opens a till or safe from the list. */
async function open(name: string, tab?: "Safes") {
  const user = userEvent.setup();
  render(<App />);
  if (tab) await user.click(screen.getByRole("link", { name: tab }));
  await user.click(screen.getByRole("link", { name: new RegExp(name) }));
  return user;
}

const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);

/** "Clear all", in the "more options" sheet that opens from the total's band. */
async function clearButton(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "More options" }));
  return within(screen.getByRole("dialog", { name: "More options" })).getByRole("button", {
    name: "Clear all",
  });
}

/** Open a breakdown from the bar at the foot of the screen; its table is then the one shown. */
async function openBreakdown(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await user.click(screen.getByRole("button", { name }));
  return screen.getByRole("table");
}

/** Set a till's float the way it is done: in Settings, beside the till's name. */
function setTillFloat(cents: number) {
  act(() => setFloat("till-1", cents));
}

describe("list of tills", () => {
  it("shows each till with its total, float and amount to bank", () => {
    setTillRow("till-1", "5000", { qty: 3 });
    render(<App />);

    const card = screen.getByRole("link", { name: /Till 1/ });
    expect(card).toHaveTextContent("€150.00");
    expect(card).toHaveTextContent("Float: €100.00");
    expect(card).toHaveTextContent("Amount to bank: €50.00");
    expect(card).toHaveTextContent(/Updated/);
  });

  it("shows the amount that can really be banked, as the till's own screen does", async () => {
    // Three 50s and a float of 75: only one 50 can go, not 75.00.
    setTillRow("till-1", "5000", { qty: 3 });
    setFloat("till-1", 7500);
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByRole("link", { name: /Till 1/ })).toHaveTextContent(
      "Amount to bank: €50.00",
    );
    await user.click(screen.getByRole("link", { name: /Till 1/ }));
    expect(screen.getByTestId("to-bank")).toHaveTextContent("€50.00");
  });

  it("has nothing to bank from a till that was never counted", () => {
    render(<App />);
    const card = screen.getByRole("link", { name: /Till 2/ });
    expect(card).toHaveTextContent("Amount to bank: €0.00");
    expect(card).toHaveTextContent("Not updated yet");
  });

  it("names the kind of screen in the page title, never the till", async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(document.title).toBe("Tills · Cash Counter");
    await user.click(screen.getByRole("link", { name: "Safes" }));
    expect(document.title).toBe("Safes · Cash Counter");
    await user.click(screen.getByRole("link", { name: /Safe 1/ }));
    expect(document.title).toBe("Safes · Cash Counter");
  });
});

describe("a tile's menu", () => {
  /** Opens a tile's menu the way a mouse does: with the right button. */
  async function openMenu(name: RegExp) {
    const user = userEvent.setup();
    render(<App />);
    await user.pointer({ keys: "[MouseRight]", target: screen.getByRole("link", { name }) });
    return { user, menu: screen.getByRole("dialog", { name: name }) };
  }

  it("opens when a finger rests on a tile, without opening the till as well", () => {
    vi.useFakeTimers();
    try {
      render(<App />);
      const card = screen.getByRole("link", { name: /Till 2/ });
      fireEvent.pointerDown(card, { clientX: 10, clientY: 10 });
      act(() => vi.advanceTimersByTime(499));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      act(() => vi.advanceTimersByTime(1));
      expect(screen.getByRole("dialog", { name: "Till 2" })).toBeInTheDocument();

      fireEvent.pointerUp(card);
      fireEvent.click(card);
      expect(screen.getByRole("link", { name: /Till 2/ })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not open when the finger moves away: that is a scroll", () => {
    vi.useFakeTimers();
    try {
      render(<App />);
      const card = screen.getByRole("link", { name: /Till 2/ });
      fireEvent.pointerDown(card, { clientX: 10, clientY: 10 });
      fireEvent.pointerMove(card, { clientX: 10, clientY: 40 });
      act(() => vi.advanceTimersByTime(800));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("leads to the till's history", async () => {
    const { user, menu } = await openMenu(/Till 1/);
    await user.click(within(menu).getByRole("button", { name: "View history" }));
    expect(window.location.hash).toBe("#/history/tills/till-1");
  });

  it("renames the till", async () => {
    const { user, menu } = await openMenu(/Till 1/);
    await user.click(within(menu).getByRole("button", { name: "Rename" }));
    const name = screen.getByLabelText("Name of Till 1");
    await user.clear(name);
    await user.type(name, "Front{Enter}");
    expect(screen.getByRole("link", { name: /Front/ })).toBeInTheDocument();
  });

  it("clears the count after asking, and only when something is counted", async () => {
    setTillRow("till-1", "5000", { qty: 3 });
    const { user, menu } = await openMenu(/Till 1/);
    await user.click(within(menu).getByRole("button", { name: "Clear the count" }));
    const ask = screen.getByRole("dialog", { name: "Clear the count" });
    await user.click(within(ask).getByRole("button", { name: "Clear the count" }));
    expect(screen.getByRole("link", { name: /Till 1/ })).toHaveTextContent("€0.00");

    await user.pointer({
      keys: "[MouseRight]",
      target: screen.getByRole("link", { name: /Till 1/ }),
    });
    expect(
      within(screen.getByRole("dialog", { name: "Till 1" })).getByRole("button", {
        name: "Clear the count",
      }),
    ).toBeDisabled();
  });

  it("removes the till after asking", async () => {
    const { user, menu } = await openMenu(/Till 3/);
    await user.click(within(menu).getByRole("button", { name: "Remove" }));
    const ask = screen.getByRole("dialog", { name: /Remove .Till 3./ });
    await user.click(within(ask).getByRole("button", { name: "Remove" }));
    expect(screen.queryByRole("link", { name: /Till 3/ })).not.toBeInTheDocument();
    expect(configStore.get().tills).toHaveLength(2);
  });
});

describe("counting a till", () => {
  it("turns quantities into totals, a total cash figure and a banking breakdown", async () => {
    const user = await open("Till 1");

    await user.type(field("€50 quantity"), "3");
    await user.type(field("€20 quantity"), "4");
    await user.type(field("€2 quantity"), "12");

    expect(field("€50 total")).toHaveValue("150.00");
    expect(screen.getByTestId("total-cash")).toHaveTextContent("€254.00");
    expect(screen.getByTestId("to-bank")).toHaveTextContent("€154.00");

    // 154 to bank: three 50s, no 20 fits, two 2-euro coins
    const bank = await openBreakdown(user, /Bank breakdown/);
    expect(within(bank).getByRole("row", { name: /€50 × 3 €150.00/ })).toBeInTheDocument();
    // What it all comes to is on the button that opened it, not repeated in it.
    expect(screen.getByRole("button", { name: /Bank breakdown/ })).toHaveTextContent("€154.00");

    expect(cashupStore.get().tills["till-1"]?.rows["200"]).toEqual({ qty: 12 });
  });

  it("works a quantity out of a typed total, including one below 1 and with a comma", async () => {
    const user = await open("Till 1");

    await user.type(field("€0.50 total"), "0.50");
    expect(field("€0.50 quantity")).toHaveValue("1");

    await user.type(field("€0.20 total"), "1,60");
    expect(field("€0.20 quantity")).toHaveValue("8");

    // Once left, the field shows the amount in full.
    await user.type(field("€50 total"), "150");
    await user.tab();
    expect(field("€50 total")).toHaveValue("150.00");
  });

  it("replaces what a field holds when typing into it again", async () => {
    const user = await open("Till 1");
    await user.type(field("€50 quantity"), "12");
    await user.tab();

    await user.click(field("€50 quantity"));
    await user.keyboard("7");
    expect(field("€50 quantity")).toHaveValue("7");
  });

  it("says what is wrong with a total, but only once the typing is over", async () => {
    const user = await open("Till 1");

    // 5.00 in 2-euro coins cannot be. While it is being typed, nothing complains:
    // it could be on its way to 50.
    await user.type(field("€2 total"), "5");
    expect(field("€2 total")).toBeValid();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await user.tab();
    expect(field("€2 total")).toBeInvalid();
    expect(field("€2 total")).toHaveValue("5");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This total is not a whole number of €2 coins.",
    );
    expect(field("€2 total")).toHaveAccessibleDescription(
      "This total is not a whole number of €2 coins.",
    );
    // What can be counted is counted: two coins.
    expect(field("€2 quantity")).toHaveValue("2");
    expect(screen.getByTestId("total-cash")).toHaveTextContent("€4.00");

    // Putting it right clears the complaint.
    await user.click(field("€2 total"));
    await user.keyboard("6");
    await user.tab();
    expect(field("€2 total")).toBeValid();
    expect(field("€2 total")).toHaveValue("6.00");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("names notes as notes when their total cannot be", async () => {
    const user = await open("Till 1");
    await user.type(field("€5 total"), "3");
    await user.tab();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This total is not a whole number of €5 notes.",
    );
    expect(field("€10 total")).toBeValid();
  });

  it("moves down the column with Enter, and puts the keyboard away at the end", async () => {
    const user = await open("Till 1");

    await user.click(field("€200 quantity"));
    await user.keyboard("2{Enter}");
    expect(field("€100 quantity")).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(field("€50 quantity")).toHaveFocus();

    // From the last coin it carries on into the notes, and the last note puts the keyboard away.
    await user.click(field("€0.01 total"));
    await user.keyboard("{Enter}");
    expect(field("€200 total")).toHaveFocus();
    await user.click(field("€5 total"));
    await user.keyboard("{Enter}");
    expect(document.body).toHaveFocus();
  });

  it("says how far a till is from its float without calling it an error", async () => {
    const user = await open("Till 1");
    await user.type(field("€50 quantity"), "1");

    // Marked on the float's button, and said at the top of its list.
    expect(
      screen.getByRole("button", { name: /Float breakdown.*€50.00 short of the float/ }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Float breakdown/ }));
    expect(
      within(screen.getByRole("region", { name: "Float breakdown" })).getByText(
        "€50.00 short of the float",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/cannot make a float/)).not.toBeInTheDocument();
    expect(screen.getByTestId("to-bank")).toHaveTextContent("€0.00");

    await user.type(field("€50 quantity"), "3");
    expect(screen.queryByText(/short of the float/)).not.toBeInTheDocument();
  });

  it("says nothing about the float of a till that is still empty", async () => {
    await open("Till 1");
    expect(screen.queryByText(/short of the float/)).not.toBeInTheDocument();
  });

  it("warns when no choice of the pieces makes the float, and says what the nearest is", async () => {
    const user = await open("Till 1");

    await user.type(field("€50 quantity"), "3"); // 150: bank 50, float 100
    expect(screen.queryByText(/cannot make a float/)).not.toBeInTheDocument();

    setTillFloat(7500); // not possible with 50s
    expect(
      screen.getByText(
        "These notes and coins cannot make a float of exactly €75.00. The nearest is €100.00, €25.00 over.",
      ),
    ).toBeInTheDocument();
    expect(cashupStore.get().floats["till-1"]).toBe(7500);

    // A float they can make ends the warning.
    setTillFloat(5000);
    expect(screen.queryByText(/cannot make a float/)).not.toBeInTheDocument();
    // The bar at the foot of the screen shows the new float.
    expect(screen.getByRole("button", { name: /Float breakdown/ })).toHaveTextContent("€50.00");
  });

  it("finds a float that banking the largest notes first would miss", async () => {
    const user = await open("Till 1");
    // 160 with a float of 100: bank the three 20s and keep the two 50s.
    await user.type(field("€50 quantity"), "2");
    await user.type(field("€20 quantity"), "3");

    expect(screen.queryByText(/cannot make a float/)).not.toBeInTheDocument();
    expect(screen.getByTestId("to-bank")).toHaveTextContent("€60.00");
    const bank = await openBreakdown(user, /Bank breakdown/);
    expect(within(bank).getByRole("row", { name: /€20 × 3 €60.00/ })).toBeInTheDocument();
  });

  it("keeps the breakdowns at the foot of the screen, one open at a time", async () => {
    const user = await open("Till 1");
    await user.type(field("€50 quantity"), "3");

    const floatTab = screen.getByRole("button", { name: /Float breakdown/ });
    const bankTab = screen.getByRole("button", { name: /Bank breakdown/ });
    expect(floatTab).toHaveAttribute("aria-expanded", "false");
    expect(floatTab).toHaveTextContent("€100.00");
    expect(bankTab).toHaveTextContent("€50.00");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();

    await user.click(floatTab);
    expect(floatTab).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("region", { name: "Float breakdown" })).toHaveTextContent("€100.00");

    // Opening the other one closes the first.
    await user.click(bankTab);
    expect(floatTab).toHaveAttribute("aria-expanded", "false");
    expect(screen.getAllByRole("table")).toHaveLength(1);
    expect(screen.getByRole("region", { name: "Bank breakdown" })).toBeInTheDocument();

    // Escape folds it away again.
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows the coins and the notes as two views, coins first", async () => {
    const user = await open("Till 1");
    const notes = screen.getByRole("tab", { name: "Notes" });
    const coins = screen.getByRole("tab", { name: "Coins" });
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Coins", "Notes"]);
    expect(coins).toHaveAttribute("aria-selected", "true");
    expect(
      within(screen.getByRole("tabpanel", { name: "Notes" })).queryByLabelText("€2 quantity"),
    ).toBeNull();
    expect(
      within(screen.getByRole("tabpanel", { name: "Coins" })).getByLabelText("€2 quantity"),
    ).toBeInTheDocument();

    await user.click(notes);
    expect(notes).toHaveAttribute("aria-selected", "true");
    expect(coins).toHaveAttribute("aria-selected", "false");

    // The arrow keys move between them too.
    await user.keyboard("{ArrowLeft}");
    expect(coins).toHaveAttribute("aria-selected", "true");
    expect(coins).toHaveFocus();
  });

  it("says why the float or the bank comes to nothing", async () => {
    const user = await open("Till 1");
    await user.click(screen.getByRole("button", { name: /^Bank/ }));
    expect(screen.getByRole("region", { name: "Bank breakdown" })).toHaveTextContent(
      "Nothing has been counted in this till yet. Whatever it holds over its float of €100.00 goes to the bank.",
    );
    await user.type(field("€50 quantity"), "1");
    expect(screen.getByRole("region", { name: "Bank breakdown" })).toHaveTextContent(
      "everything counted stays in the till as the float, and it is still €50.00 short of €100.00.",
    );
    await user.type(field("€50 quantity"), "{Backspace}2");
    expect(screen.getByRole("region", { name: "Bank breakdown" })).toHaveTextContent(
      "what was counted is exactly the float of €100.00.",
    );
    // With something to bank, its breakdown instead.
    await user.type(field("€20 quantity"), "1");
    expect(
      within(screen.getByRole("region", { name: "Bank breakdown" })).getByRole("table"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Float/ }));
    expect(
      within(screen.getByRole("region", { name: "Float breakdown" })).getByRole("table"),
    ).toBeInTheDocument();
  });

  it("puts every till in the header as a tab, and moves between them", async () => {
    const user = await open("Till 1");
    const tabs = screen.getByRole("navigation", { name: "Tills" });
    expect(
      within(tabs)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Till 1", "Till 2", "Till 3"]);
    expect(within(tabs).getByRole("link", { name: "Till 1" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await user.click(within(tabs).getByRole("link", { name: "Till 3" }));
    expect(window.location.hash).toBe("#/tills/till-3");
    expect(screen.getByRole("heading", { level: 1, name: "Till 3" })).toBeInTheDocument();
    // This one comes first now, and the others follow round.
    expect(
      within(screen.getByRole("navigation", { name: "Tills" }))
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Till 3", "Till 1", "Till 2"]);
    // "More options" is on the total's band, and clearing is inside it, not in the header.
    expect(screen.getByRole("button", { name: "More options" }).closest(".dock__total")).not.toBe(
      null,
    );
    expect(screen.queryByRole("button", { name: "Clear all" })).not.toBeInTheDocument();
  });

  it("lets the clear button be pressed only when there is something to clear", async () => {
    const user = await open("Till 1");
    expect(await clearButton(user)).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Close" }));
    await user.type(field("€50 quantity"), "3");
    expect(await clearButton(user)).toBeEnabled();
  });

  describe("by weight", () => {
    async function openWithWeights() {
      const user = await open("Till 1");
      expect(screen.queryByLabelText("€2 weight in grams")).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "More options" }));
      await user.click(screen.getByRole("switch", { name: "Show weight" }));
      await user.click(screen.getByRole("button", { name: "Close" }));
      return user;
    }

    it("counts coins once weights are switched on", async () => {
      const user = await openWithWeights();

      await user.type(field("€2 weight in grams"), "85"); // 10 coins of 8.5 g
      expect(field("€2 quantity")).toHaveValue("10");
      expect(field("€2 total")).toHaveValue("20.00");
      // Notes are not weighed: their view has no weight column at all.
      expect(screen.queryByLabelText("€50 weight in grams")).not.toBeInTheDocument();
      expect(settingsStore.get().showWeight).toBe(true);
    });

    it("takes a reading a little under as the full count", async () => {
      const user = await openWithWeights();
      // seven 20c coins weigh 40.18 g
      await user.type(field("€0.20 weight in grams"), "40.1");
      await user.tab();
      expect(field("€0.20 quantity")).toHaveValue("7");
      expect(field("€0.20 weight in grams")).toBeValid();
      expect(field("€0.20 weight in grams")).toHaveValue("40.1");
    });

    it("asks for another look when a reading falls between two counts", async () => {
      const user = await openWithWeights();
      await user.type(field("€2 weight in grams"), "90"); // 10.6 coins
      // Still in the same row (its total): nothing is said until the row is left.
      await user.tab();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      await user.tab();
      expect(field("€2 weight in grams")).toBeInvalid();
      expect(screen.getByRole("alert")).toHaveTextContent(
        "This weight is between 10 and 11 coins. Weigh again, or type the quantity.",
      );

      // With the weights hidden again there is nothing left to correct.
      await user.click(screen.getByRole("button", { name: "More options" }));
      await user.click(screen.getByRole("switch", { name: "Show weight" }));
      await user.click(screen.getByRole("button", { name: "Close" }));
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(field("€2 total")).toBeValid();
    });
  });

  it("clears only this till, or every till, after asking", async () => {
    setTillRow("till-2", "5000", { qty: 1 });
    const user = await open("Till 1");
    await user.type(field("€50 quantity"), "3");

    await user.click(await clearButton(user));
    const question = screen.getByRole("dialog", { name: "Clear all" });
    expect(question).toHaveTextContent("Clear what has been counted? This cannot be undone.");
    await user.click(within(question).getByRole("button", { name: "Cancel" }));
    expect(field("€50 quantity")).toHaveValue("3");

    // Only this till: the others keep their count.
    await user.click(await clearButton(user));
    await user.click(
      within(screen.getByRole("dialog", { name: "Clear all" })).getByRole("button", {
        name: "Only Till 1",
      }),
    );
    expect(field("€50 quantity")).toHaveValue("");
    expect(screen.getByTestId("total-cash")).toHaveTextContent("€0.00");
    expect(cashupStore.get().tills["till-2"]?.rows["5000"]).toEqual({ qty: 1 });
    // The count that was just cleared stays in the history.
    expect(historyStore.get().tills["till-1"]?.map((point) => point.pieces["5000"])).toEqual([3]);

    // Now this one is empty: only "all tills" is left to do.
    await user.click(await clearButton(user));
    const again = screen.getByRole("dialog", { name: "Clear all" });
    expect(within(again).getByRole("button", { name: "Only Till 1" })).toBeDisabled();
    await user.click(within(again).getByRole("button", { name: "All tills" }));
    expect(cashupStore.get().tills["till-2"]?.rows).toEqual({});
    expect(await clearButton(user)).toBeDisabled();
  });

  it("goes back to the list", async () => {
    const user = await open("Till 1");
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByRole("link", { name: /Till 3/ })).toBeInTheDocument();
  });

  it("returns to the list when the till in the address does not exist", () => {
    window.history.replaceState(null, "", "#/tills/gone");
    render(<App />);
    expect(screen.getByRole("link", { name: /Till 1/ })).toBeInTheDocument();
    expect(window.location.hash).toBe("#/tills");
  });

  it("shows the list for an address that cannot be read at all", () => {
    window.history.replaceState(null, "", "#/tills/50%");
    render(<App />);
    expect(screen.getByRole("link", { name: /Till 1/ })).toBeInTheDocument();
  });
});

describe("counting a safe", () => {
  it("adds up rolls, loose pieces and other items", async () => {
    const user = await open("Safe 1", "Safes");

    await user.type(field("€2 rolls"), "4"); // 4 × 25 × 2.00 = 200.00
    await user.type(field("€0.50 loose"), "13"); // 6.50
    await user.type(field("€20 loose"), "15"); // 300.00
    await user.type(field("Other item 1 name"), "Vouchers");
    await user.type(field("Other item 1 value"), "35.5");

    // Each row shows what it comes to, and the top of the screen the whole safe.
    expect(field("€2 rolls").closest(".row")).toHaveTextContent("€200.00");
    expect(screen.getByTestId("grand-total")).toHaveTextContent("€542.00");

    // The totals wait at the foot of the screen.
    await user.click(screen.getByRole("button", { name: /Totals/ }));
    const totals = screen.getByRole("region", { name: "Totals" });
    expect(within(totals).getByText("Total loose bills").closest("div")).toHaveTextContent(
      "€300.00",
    );
    expect(within(totals).getByText("Coins in rolls").closest("div")).toHaveTextContent("€200.00");
    expect(within(totals).getByText("Total loose coins").closest("div")).toHaveTextContent("€6.50");
    expect(within(totals).getByText("Total other items").closest("div")).toHaveTextContent(
      "€35.50",
    );
    await user.click(screen.getByRole("button", { name: /Totals/ }));

    // Notes are never rolled.
    expect(screen.queryByLabelText("€20 rolls")).not.toBeInTheDocument();
    // A new empty row is ready for the next item.
    expect(field("Other item 2 name")).toHaveValue("");
    expect(cashupStore.get().safes["safe-1"]?.others).toEqual([
      expect.objectContaining({ name: "Vouchers", cents: 3550 }),
    ]);

    // Left alone, the value shows in full.
    await user.tab();
    expect(field("Other item 1 value")).toHaveValue("35.50");
  });

  it("says how many coins a roll holds, in plain sight and to screen readers", async () => {
    await open("Safe 1", "Safes");
    expect(screen.getByText("× 25", { selector: "#safe-200-roll *" })).toBeInTheDocument();
    expect(field("€2 rolls")).toHaveAccessibleDescription("25 per roll");
    expect(field("€0.05 rolls")).toHaveAccessibleDescription("50 per roll");
  });

  it("moves down the column with Enter", async () => {
    const user = await open("Safe 1", "Safes");
    await user.click(field("€2 rolls"));
    await user.keyboard("4{Enter}");
    expect(field("€1 rolls")).toHaveFocus();

    // From the last coin it carries on into the notes.
    await user.click(field("€0.01 loose"));
    await user.keyboard("{Enter}");
    expect(field("€200 loose")).toHaveFocus();
  });

  it("keeps the typed-in row in place while it becomes an item", async () => {
    const user = await open("Safe 1", "Safes");
    const name = field("Other item 1 name");
    await user.type(name, "Cheque");
    expect(name).toHaveFocus();
    expect(name).toHaveValue("Cheque");
  });

  it("removes an other item after asking", async () => {
    const user = await open("Safe 1", "Safes");
    expect(screen.getByText("No other items added.")).toBeInTheDocument();

    await user.type(field("Other item 1 name"), "Vouchers");
    expect(screen.queryByText("No other items added.")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove Vouchers" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove" }));
    expect(screen.getByText("No other items added.")).toBeInTheDocument();
    expect(cashupStore.get().safes["safe-1"]?.others).toEqual([]);
  });

  it("clears everything after asking, the same way a till does", async () => {
    const user = await open("Safe 1", "Safes");
    await user.type(field("€2 rolls"), "4");
    await user.type(field("Other item 1 name"), "Vouchers");

    // One way to clear, in "more options", as on a till.
    await user.click(await clearButton(user));
    const question = screen.getByRole("dialog", { name: "Clear all" });
    expect(within(question).getByRole("button", { name: "All safes" })).toBeEnabled();
    await user.click(within(question).getByRole("button", { name: "Only Safe 1" }));

    expect(field("€2 rolls")).toHaveValue("");
    expect(screen.getByTestId("grand-total")).toHaveTextContent("€0.00");
  });

  it("shows the safe's total in the list", async () => {
    const user = await open("Safe 1", "Safes");
    await user.type(field("€2 rolls"), "1");
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByRole("link", { name: /Safe 1/ })).toHaveTextContent("€50.00");
  });
});

describe("moving between screens", () => {
  it("takes keyboard focus to the new screen, and back to where it came from", async () => {
    const user = await open("Till 2");
    expect(screen.getByRole("heading", { level: 1, name: "Till 2" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByRole("link", { name: /Till 2/ })).toHaveFocus();
  });

  it("leaves focus on the tab when switching between tills and safes", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("link", { name: "Safes" }));
    expect(screen.getByRole("link", { name: "Safes" })).toHaveFocus();
  });
});

describe("settings", () => {
  async function openSettings() {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Settings" }));
    return user;
  }

  it("adds, renames and removes tills", async () => {
    const user = await openSettings();

    await user.click(screen.getByRole("button", { name: "Add till" }));
    expect(configStore.get().tills).toHaveLength(4);

    await user.click(screen.getByRole("button", { name: "Rename Till 4" }));
    const name = screen.getByLabelText("Name of Till 4");
    await user.clear(name);
    await user.type(name, "Drive-through{Enter}");
    expect(configStore.get().tills[3]?.name).toBe("Drive-through");
    expect(screen.getByRole("button", { name: "Rename Drive-through" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Remove Till 2" }));
    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(configStore.get().tills.map((till) => till.name)).toEqual([
      "Till 1",
      "Till 3",
      "Drive-through",
    ]);
  });

  it("ends a rename with the tick, and stays ended", async () => {
    const user = await openSettings();
    await user.click(screen.getByRole("button", { name: "Rename Till 1" }));
    const name = screen.getByLabelText("Name of Till 1");
    await user.clear(name);
    await user.type(name, "Front");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(configStore.get().tills[0]?.name).toBe("Front");
    // The field is gone and the pencil is back, with the keyboard on it.
    expect(screen.queryByLabelText(/^Name of/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rename Front" })).toHaveFocus();
  });

  it("gives a rename up with Escape, without closing Settings", async () => {
    const user = await openSettings();
    await user.click(screen.getByRole("button", { name: "Rename Till 1" }));
    await user.type(screen.getByLabelText("Name of Till 1"), " and a half{Escape}");

    expect(configStore.get().tills[0]?.name).toBe("Till 1");
    expect(screen.queryByLabelText(/^Name of/)).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Settings" })).toBeInTheDocument();
  });

  it("puts the old name back when a name is left empty", async () => {
    const user = await openSettings();
    await user.click(screen.getByRole("button", { name: "Rename Till 1" }));
    await user.clear(screen.getByLabelText("Name of Till 1"));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(configStore.get().tills[0]?.name).toBe("Till 1");
  });

  it("keeps a new name when focus simply moves on", async () => {
    const user = await openSettings();
    await user.click(screen.getByRole("button", { name: "Rename Till 1" }));
    await user.type(screen.getByLabelText("Name of Till 1"), "!");
    await user.click(screen.getByRole("button", { name: "Add safe" }));

    expect(configStore.get().tills[0]?.name).toBe("Till 1!");
    expect(screen.queryByLabelText(/^Name of/)).not.toBeInTheDocument();
  });

  it("sets each till's float beside its name, with decimals", async () => {
    const user = await openSettings();
    const float = screen.getByLabelText("Float of Till 2");
    expect(float).toHaveValue("100");
    await user.clear(float);
    await user.type(float, "75.50");
    expect(cashupStore.get().floats["till-2"]).toBe(7550);
    expect(cashupStore.get().floats["till-1"]).toBeUndefined();
  });

  it("cannot remove the only safe", async () => {
    await openSettings();
    expect(screen.getByRole("button", { name: "Remove Safe 1" })).toBeDisabled();
  });

  it("switches language, and the tills nobody has renamed follow", async () => {
    syncSettingsToPage();
    const user = await openSettings();

    await user.selectOptions(screen.getByRole("combobox", { name: "Language" }), "es");
    expect(await screen.findByRole("heading", { name: "Ajustes" })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("es");
    expect(settingsStore.get().language).toBe("es");
    expect(screen.getByRole("link", { name: /Caja 1/ })).toBeInTheDocument();
  });

  it("writes decimals the way the language does", async () => {
    syncSettingsToPage();
    settingsStore.set((settings) => ({ ...settings, language: "es" }));
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("link", { name: /Caja 1/ }));

    const total = field("Total de 0,50 €");
    expect(total).toHaveAttribute("placeholder", "Total");
    await user.type(total, "12.5");
    expect(total).toHaveValue("12,5");
    await user.tab();
    expect(total).toHaveValue("12,50");
    expect(field("Cantidad de 0,50 €")).toHaveValue("25");
  });

  it("switches between light, dark and the system's appearance", async () => {
    syncSettingsToPage();
    const user = await openSettings();

    await user.click(screen.getByRole("radio", { name: "Dark" }));
    expect(document.documentElement.dataset.theme).toBe("dark");

    await user.click(screen.getByRole("radio", { name: "System" }));
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it("shows which version is running", async () => {
    await openSettings();
    expect(screen.getByText(/Version \d+\.\d+\.\d+ \(\w+\)/)).toBeInTheDocument();
  });

  describe("your data", () => {
    const fileInput = () => document.querySelector<HTMLInputElement>('input[type="file"]')!;

    it("restores a backup after asking, and says when it was saved", async () => {
      setTillRow("till-1", "5000", { qty: 3 });
      const backup = createBackup(new Date(2026, 11, 5, 23, 0));
      const file = new File([JSON.stringify(backup)], "cash-counter-2026-12-05.json", {
        type: "application/json",
      });
      // Since then the till has been counted again.
      setTillRow("till-1", "5000", { qty: 9 });

      const user = await openSettings();
      await user.upload(fileInput(), file);
      const question = await screen.findByRole("dialog", { name: "Restore a backup" });
      expect(question).toHaveTextContent("the backup saved on Dec 5, 2026, 11:00 PM");
      expect(cashupStore.get().tills["till-1"]?.rows["5000"]?.qty).toBe(9);

      await user.click(within(question).getByRole("button", { name: "Restore" }));
      expect(cashupStore.get().tills["till-1"]?.rows["5000"]?.qty).toBe(3);
      // Answering the question leaves Settings open, with a word that it worked.
      expect(screen.getByRole("dialog", { name: "Settings" })).toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent("Backup restored.");
    });

    it("leaves everything alone when the question is answered with Cancel", async () => {
      const file = new File([JSON.stringify(createBackup())], "backup.json", {
        type: "application/json",
      });
      setTillRow("till-1", "5000", { qty: 9 });

      const user = await openSettings();
      await user.upload(fileInput(), file);
      const question = await screen.findByRole("dialog", { name: "Restore a backup" });
      await user.click(within(question).getByRole("button", { name: "Cancel" }));
      expect(cashupStore.get().tills["till-1"]?.rows["5000"]?.qty).toBe(9);
      expect(screen.getByRole("dialog", { name: "Settings" })).toBeInTheDocument();
    });

    it("says so when a file is not a backup", async () => {
      const user = await openSettings();
      await user.upload(
        fileInput(),
        new File(['{"holiday":"photos"}'], "other.json", { type: "application/json" }),
      );
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "That file is not a Cash Counter backup.",
      );
      expect(screen.queryByRole("dialog", { name: "Restore a backup" })).not.toBeInTheDocument();
    });

    it("deletes everything after asking", async () => {
      setTillRow("till-1", "5000", { qty: 3 });
      setSafeRow("safe-1", "200", { rolls: 1, loose: 0 });
      const user = await openSettings();

      await user.click(screen.getByRole("button", { name: "Delete all data" }));
      const question = screen.getByRole("dialog", { name: "Delete all data" });
      expect(question).toHaveTextContent("This cannot be undone.");
      await user.click(within(question).getByRole("button", { name: "Delete all data" }));

      expect(cashupStore.get()).toEqual({ tills: {}, safes: {}, floats: {} });
      expect(historyStore.get()).toEqual({ tills: {}, safes: {} });
      expect(screen.getByRole("link", { name: /Till 1/ })).toHaveTextContent("€0.00");
    });

    it("saves a backup as a file", async () => {
      const createObjectURL = vi.fn<(file: Blob) => string>(() => "blob:backup");
      vi.stubGlobal(
        "URL",
        Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn<(url: string) => void>() }),
      );
      let downloaded: string | undefined;
      const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        downloaded = this.download;
      });

      setTillRow("till-1", "5000", { qty: 3 });
      const user = await openSettings();
      await user.click(screen.getByRole("button", { name: "Save a backup" }));

      expect(downloaded).toMatch(/^cash-counter-\d{4}-\d{2}-\d{2}\.json$/);
      const file = createObjectURL.mock.calls[0]![0];
      const saved = JSON.parse(await file.text()) as ReturnType<typeof createBackup>;
      expect(saved.app).toBe("cash-counter");
      expect(saved.cashup.tills["till-1"]?.rows["5000"]).toEqual({ qty: 3 });

      click.mockRestore();
      vi.unstubAllGlobals();
    });
  });
});

describe("history", () => {
  const day = 24 * 60 * 60 * 1000;
  const at = new Date(2026, 11, 5, 23, 0).getTime();
  /** A count holding these pieces. */
  const count = (timestamp: number, pieces: Record<string, number>, others = 0) => ({
    timestamp,
    pieces,
    others,
  });

  it("says so when nothing has been counted yet", async () => {
    const user = await open("Till 1");
    await user.click(screen.getByRole("button", { name: "More options" }));
    await user.click(screen.getByRole("button", { name: "View history" }));
    expect(screen.getAllByText("No historical data available").length).toBeGreaterThan(0);
  });

  it("is one tap away from the lists, and leads back to them", async () => {
    setTillRow("till-1", "5000", { qty: 3 });
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("link", { name: "History" }));
    expect(screen.getByRole("heading", { name: "History" })).toHaveFocus();
    expect(document.title).toBe("History · Cash Counter");
    expect(screen.getByRole("slider")).toHaveAttribute(
      "aria-valuetext",
      expect.stringContaining("Till 1 €150.00"),
    );

    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByRole("link", { name: /Till 1/ })).toBeInTheDocument();
  });

  it("draws a line for each till, named in a legend, and reads them all point by point", async () => {
    historyStore.set({
      tills: {
        "till-1": [
          count(at - 2 * day, { "5000": 12 }),
          count(at - day, { "5000": 13 }),
          count(at, { "5000": 14 }),
        ],
        "till-2": [count(at - day, { "2000": 5 })],
      },
      safes: {},
    });

    window.history.replaceState(null, "", "#/history");
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByRole("figure")).toHaveTextContent("Total cash in each till");
    const legend = within(screen.getByRole("figure")).getByRole("list");
    expect(
      within(legend)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Till 1€700.00", "Till 2€100.00"]);

    const chart = screen.getByRole("slider");
    expect(chart).toHaveAttribute("aria-valuemax", "3");
    expect(chart).toHaveAttribute("aria-valuetext", expect.stringContaining("Till 1 €700.00"));

    chart.focus();
    await user.keyboard("{ArrowLeft}");
    expect(chart).toHaveAttribute(
      "aria-valuetext",
      expect.stringContaining("Till 1 €650.00; Till 2 €100.00"),
    );
    await user.keyboard("{Home}");
    // Till 2 had not been counted yet then.
    expect(chart.getAttribute("aria-valuetext")).not.toContain("Till 2");

    // The same numbers as a table, newest first, a column for each till.
    await user.click(screen.getByRole("button", { name: "Show table" }));
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent("DateTill 1Till 2");
    expect(rows[1]).toHaveTextContent("€700.00–");
    expect(rows[2]).toHaveTextContent("€650.00€100.00");
  });

  it("shows one till's coins and notes with a line for each denomination", async () => {
    historyStore.set({
      tills: {
        "till-1": [
          count(at - day, { "5000": 2, "2000": 1, "200": 10, "1": 0 }),
          count(at, { "5000": 3, "2000": 0, "200": 12, "100": 4 }),
        ],
      },
      safes: {},
    });
    window.history.replaceState(null, "", "#/history/tills/till-1");
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByRole("combobox", { name: "Show" })).toHaveValue("tills:till-1");
    const coins = screen.getByRole("tabpanel", { name: "Coins" });
    expect(within(coins).getByRole("figure")).toHaveTextContent("Coins in Till 1");
    // Only the coins it ever held: €2 and €1.
    expect(
      within(within(coins).getByRole("list"))
        .getAllByRole("listitem")
        .map((i) => i.textContent),
    ).toEqual(["€2€24.00", "€1€4.00"]);

    const notes = screen.getByRole("tabpanel", { name: "Notes" });
    expect(
      within(within(notes).getByRole("list"))
        .getAllByRole("listitem")
        .map((i) => i.textContent),
    ).toEqual(["€50€150.00", "€20€0.00"]);

    // Back to the line for each till.
    await user.selectOptions(screen.getByRole("combobox", { name: "Show" }), "All tills");
    expect(screen.getByRole("figure")).toHaveTextContent("Total cash in each till");
  });

  it("opens on a safe when it is reached from one, with its other items as a line too", async () => {
    historyStore.set({
      tills: { "till-1": [count(at, { "5000": 14 })] },
      safes: {
        "safe-1": [count(at - day, { "200": 50 }, 0), count(at, { "200": 50, "5000": 1 }, 1250)],
      },
    });
    const user = await open("Safe 1", "Safes");
    await user.click(screen.getByRole("button", { name: "More options" }));
    await user.click(screen.getByRole("button", { name: "View history" }));

    expect(screen.getByRole("combobox", { name: "Show" })).toHaveValue("safes:safe-1");
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Coins",
      "Notes",
      "Other",
    ]);
    const other = screen.getByRole("tabpanel", { name: "Other" });
    expect(within(other).getByRole("figure")).toHaveTextContent("Other items in Safe 1");
    expect(within(other).getByRole("slider")).toHaveAttribute(
      "aria-valuetext",
      expect.stringContaining("€12.50"),
    );

    await user.selectOptions(screen.getByRole("combobox", { name: "Show" }), "All safes");
    expect(screen.getByRole("figure")).toHaveTextContent("Total in each safe");
    expect(screen.getByRole("slider")).toHaveAttribute(
      "aria-valuetext",
      expect.stringContaining("Safe 1 €162.50"),
    );
  });

  it("says so for the safes alone when only tills have been counted", () => {
    historyStore.set({ tills: { "till-1": [count(at, { "5000": 14 })] }, safes: {} });
    window.history.replaceState(null, "", "#/history/safes");
    render(<App />);

    expect(screen.getByText("No historical data available")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Show" })).toHaveValue("safes");
  });
});
