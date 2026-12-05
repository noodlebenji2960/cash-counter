import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import App from "./App";
import { setTillInput } from "./state/actions";
import { cashupStore, configStore, historyStore, settingsStore } from "./state/stores";
import { syncSettingsToPage } from "./state/theme";

/** Renders the app and opens a till or safe from the list. */
async function open(name: string, tab?: "Safe") {
  const user = userEvent.setup();
  render(<App />);
  if (tab) await user.click(screen.getByRole("link", { name: tab }));
  await user.click(screen.getByRole("link", { name: new RegExp(name) }));
  return user;
}

const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);

describe("list of tills", () => {
  it("shows each till with its total, float and amount to bank", () => {
    setTillInput("till-1", 50, { qty: "3", total: "150.00" });
    render(<App />);

    const card = screen.getByRole("link", { name: /Till 1/ });
    expect(card).toHaveTextContent("€150.00");
    expect(card).toHaveTextContent("Float: €100.00");
    expect(card).toHaveTextContent("Amount to bank: €50.00");
    expect(card).toHaveTextContent(/Updated/);
  });

  it("never shows a negative amount to bank", () => {
    render(<App />);
    const card = screen.getByRole("link", { name: /Till 2/ });
    expect(card).toHaveTextContent("Amount to bank: €0.00");
    expect(card).toHaveTextContent("Not updated yet");
  });

  it("names the kind of screen in the page title, never the till", async () => {
    render(<App />);
    expect(document.title).toBe("Tills · Cash Counter");
    await userEvent.setup().click(screen.getByRole("link", { name: "Safe" }));
    expect(document.title).toBe("Safe · Cash Counter");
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

    // €154 to bank: 3 × €50, then no €20 fits… the breakdown lists what goes
    const bank = screen.getByRole("table");
    expect(within(bank).getByRole("row", { name: /€50 × 3 €150.00/ })).toBeInTheDocument();
    expect(within(bank).getByRole("row", { name: /Total €154.00/ })).toBeInTheDocument();

    expect(cashupStore.get().tills["till-1"]?.inputs["2"]).toEqual({
      qty: "12",
      total: "24.00",
      weight: "102",
    });
  });

  it("works a quantity out of a typed total, including one below 1 and with a comma", async () => {
    const user = await open("Till 1");

    await user.type(field("€0.50 total"), "0.50");
    expect(field("€0.50 quantity")).toHaveValue("1");

    await user.type(field("€0.20 total"), "1,60");
    expect(field("€0.20 total")).toHaveValue("1.60");
    expect(field("€0.20 quantity")).toHaveValue("8");
  });

  it("marks a total that is less than one piece", async () => {
    const user = await open("Till 1");
    await user.type(field("€5 total"), "3");
    expect(field("€5 total")).toBeInvalid();
    expect(field("€10 total")).toBeValid();
  });

  it("moves along the row and down with Enter", async () => {
    const user = await open("Till 1");

    await user.click(field("€200 quantity"));
    await user.keyboard("{Enter}");
    expect(field("€200 total")).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(field("€100 quantity")).toHaveFocus();
  });

  it("warns when the float cannot be built exactly, and stops once it can", async () => {
    const user = await open("Till 1");

    await user.type(field("€50 quantity"), "3"); // €150: bank €50, float €100
    expect(screen.queryByText(/Cannot build an exact float/)).not.toBeInTheDocument();

    const float = field("Float target (€)");
    await user.clear(float);
    await user.type(float, "75"); // not possible with €50 notes
    expect(screen.getByText(/Cannot build an exact float of €75.00/)).toBeInTheDocument();
    expect(cashupStore.get().floatAmounts["till-1"]).toBe(75);
  });

  it("accepts a float with decimals", async () => {
    const user = await open("Till 1");
    const float = field("Float target (€)");
    await user.clear(float);
    await user.type(float, "100.50");
    expect(float).toHaveValue("100.50");
    expect(cashupStore.get().floatAmounts["till-1"]).toBe(100.5);
  });

  it("folds the breakdowns away and back", async () => {
    const user = await open("Till 1");
    await user.type(field("€50 quantity"), "3");

    // The float breakdown starts folded and shows its sum in the heading.
    const floatToggle = screen.getByRole("button", { name: /Float breakdown/ });
    expect(floatToggle).toHaveAttribute("aria-expanded", "false");
    expect(floatToggle).toHaveTextContent("(€100.00)");

    await user.click(floatToggle);
    expect(floatToggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getAllByRole("table")).toHaveLength(2);
  });

  it("counts coins by weight once weights are switched on", async () => {
    const user = await open("Till 1");
    expect(screen.queryByLabelText("€2 weight in grams")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "More options" }));
    await user.click(screen.getByRole("switch", { name: "Show weight" }));
    await user.click(screen.getByRole("button", { name: "Close" }));

    await user.type(field("€2 weight in grams"), "85"); // 10 coins of 8.5 g
    expect(field("€2 quantity")).toHaveValue("10");
    expect(field("€2 total")).toHaveValue("20.00");
    expect(field("€50 weight in grams")).toBeDisabled();
    expect(settingsStore.get().showWeight).toBe(true);
  });

  it("clears the till only after asking", async () => {
    const user = await open("Till 1");
    await user.type(field("€50 quantity"), "3");

    await user.click(screen.getByRole("button", { name: "Clear all" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(field("€50 quantity")).toHaveValue("3");

    await user.click(screen.getByRole("button", { name: "Clear all" }));
    await user.click(screen.getByRole("button", { name: "Yes" }));
    expect(field("€50 quantity")).toHaveValue("");
    expect(screen.getByTestId("total-cash")).toHaveTextContent("€0.00");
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
});

describe("counting a safe", () => {
  it("adds up rolls, loose pieces and other items", async () => {
    const user = await open("Office", "Safe");

    await user.type(field("€2 rolls"), "4"); // 4 × 25 × €2 = €200
    await user.type(field("€0.50 loose"), "13"); // €6.50
    await user.type(field("€20 loose"), "15"); // €300
    await user.type(field("Other item 1 name"), "Vouchers");
    await user.type(field("Other item 1 value"), "35.5");

    expect(screen.getByRole("row", { name: /€2 .*€200.00/ })).toBeInTheDocument();
    expect(screen.getByTestId("grand-total")).toHaveTextContent("€542.00");
    expect(screen.getByText("Total loose bills").closest("div")).toHaveTextContent("€300.00");
    expect(screen.getByText("Total loose coins").closest("div")).toHaveTextContent("€6.50");
    expect(screen.getByText("Total other items").closest("div")).toHaveTextContent("€35.50");

    // Notes are never rolled.
    expect(screen.queryByLabelText("€20 rolls")).not.toBeInTheDocument();
    // A new empty row is ready for the next item.
    expect(field("Other item 2 name")).toHaveValue("");
    expect(cashupStore.get().safes["safe-1"]?.others).toEqual([
      expect.objectContaining({ name: "Vouchers", value: "35.5" }),
    ]);
  });

  it("keeps the typed-in row in place while it becomes an item", async () => {
    const user = await open("Office", "Safe");
    const name = field("Other item 1 name");
    await user.type(name, "Cheque");
    expect(name).toHaveFocus();
    expect(name).toHaveValue("Cheque");
  });

  it("removes an other item after asking", async () => {
    const user = await open("Office", "Safe");
    expect(screen.getByText("No other items added.")).toBeInTheDocument();

    await user.type(field("Other item 1 name"), "Vouchers");
    expect(screen.queryByText("No other items added.")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove Vouchers" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove" }));
    expect(screen.getByText("No other items added.")).toBeInTheDocument();
    expect(cashupStore.get().safes["safe-1"]?.others).toEqual([]);
  });

  it("clears everything with the button at the bottom", async () => {
    const user = await open("Office", "Safe");
    await user.type(field("€2 rolls"), "4");
    await user.type(field("Other item 1 name"), "Vouchers");

    await user.click(screen.getAllByRole("button", { name: "Clear all" }).at(-1)!);
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Clear all" }));

    expect(field("€2 rolls")).toHaveValue("");
    expect(screen.getByTestId("grand-total")).toHaveTextContent("€0.00");
  });

  it("shows the safe's total in the list", async () => {
    const user = await open("Office", "Safe");
    await user.type(field("€2 rolls"), "1");
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByRole("link", { name: /Office/ })).toHaveTextContent("€50.00");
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

    await user.click(screen.getByRole("button", { name: "Remove Till 2" }));
    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(configStore.get().tills.map((till) => till.name)).toEqual([
      "Till 1",
      "Till 3",
      "Drive-through",
    ]);
  });

  it("puts the old name back when a name is left empty", async () => {
    const user = await openSettings();
    await user.click(screen.getByRole("button", { name: "Rename Till 1" }));
    await user.clear(screen.getByLabelText("Name of Till 1"));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(configStore.get().tills[0]?.name).toBe("Till 1");
  });

  it("cannot remove the only safe", async () => {
    await openSettings();
    expect(screen.getByRole("button", { name: "Remove Office" })).toBeDisabled();
  });

  it("switches language", async () => {
    syncSettingsToPage();
    const user = await openSettings();

    await user.selectOptions(screen.getByRole("combobox", { name: "Language" }), "es");
    expect(await screen.findByRole("heading", { name: "Ajustes" })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("es");
    expect(settingsStore.get().language).toBe("es");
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
});

describe("history", () => {
  it("says so when nothing has been counted yet", async () => {
    const user = await open("Till 1");
    await user.click(screen.getByRole("button", { name: "More options" }));
    await user.click(screen.getByRole("button", { name: "View history" }));
    expect(screen.getByText("No historical data available")).toBeInTheDocument();
  });

  it("plots the counts and reads them out point by point", async () => {
    const day = 24 * 60 * 60 * 1000;
    const at = new Date(2026, 11, 5, 23, 0).getTime();
    const entry = (timestamp: number, total: string) => ({
      timestamp,
      cashupStates: {
        tills: { "till-1": { inputs: { "50": { qty: "1", total } }, lastUpdated: timestamp } },
        safes: {},
        floatAmounts: {},
      },
    });
    historyStore.set([entry(at - 2 * day, "600"), entry(at - day, "650"), entry(at, "700")]);

    window.history.replaceState(null, "", "#/tills/till-1/history");
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByText("Total cash in all tills")).toBeInTheDocument();
    const chart = screen.getByRole("slider");
    expect(chart).toHaveAttribute("aria-valuemax", "3");
    expect(chart).toHaveAttribute("aria-valuetext", expect.stringContaining("€700.00"));

    chart.focus();
    await user.keyboard("{ArrowLeft}");
    expect(chart).toHaveAttribute("aria-valuetext", expect.stringContaining("€650.00"));
    await user.keyboard("{Home}");
    expect(chart).toHaveAttribute("aria-valuetext", expect.stringContaining("€600.00"));

    // The same numbers as a table, newest first.
    await user.click(screen.getByRole("button", { name: "Show table" }));
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(4);
    expect(rows[1]).toHaveTextContent("€700.00");

    // One denomination instead of the total.
    await user.selectOptions(screen.getByRole("combobox", { name: "Show" }), "20");
    expect(screen.getByRole("figure")).toHaveTextContent("€20 in all tills");
    expect(screen.getByRole("slider")).toHaveAttribute(
      "aria-valuetext",
      expect.stringContaining("€0.00"),
    );
  });
});
