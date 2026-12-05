import { describe, expect, it, vi } from "vitest";
import { fromV1, migrateStorage } from "./migrate";
import { cashupStore, configStore, historyStore, reloadStores, settingsStore } from "./stores";
import { storageKey } from "./storageKeys";

/** What the first version of the app left in storage after an evening's count. */
const v1 = {
  config: {
    tills: [
      { id: "till-1", name: "Front", defaultFloat: 100 },
      { id: "t2", name: "Bar", defaultFloat: 100 },
    ],
    safes: [{ id: "safe-1", name: "Office" }],
  },
  cashup: {
    tills: {
      "till-1": {
        inputs: {
          "50": { qty: "3", total: "150.00" },
          "0.5": { qty: "4", total: "2.00", weight: "31.2" },
          // typed as a total that two-euro coins cannot make
          "2": { qty: "2", total: "5" },
          "200": { qty: "0", total: "0" },
        },
        lastUpdated: 1_800_000_000_000,
      },
    },
    safes: {
      "safe-1": {
        inputs: { "2": { rolls: "4", loose: "" }, "20": { rolls: "", loose: "15" } },
        others: [{ id: "o1", name: "Vouchers", value: "35.5" }],
        lastUpdated: 1_800_000_000_500,
      },
    },
    floatAmounts: { "till-1": 75.5 },
  },
  settings: { showWeight: true, theme: "dark", language: "es", analytics: false },
};

const day = 24 * 60 * 60 * 1000;
const v1Entry = (timestamp: number, fifties: string, safeRolls: string) => ({
  timestamp,
  cashupStates: {
    tills: {
      "till-1": { inputs: { "50": { qty: fifties, total: "0" } }, lastUpdated: 0 },
      t2: { inputs: { "50": { qty: "1", total: "50.00" } }, lastUpdated: 0 },
    },
    safes: { "safe-1": { inputs: { "2": { rolls: safeRolls, loose: "" } }, others: [] } },
    floatAmounts: {},
  },
});

function storeV1(data: Record<string, unknown>): void {
  for (const [name, value] of Object.entries(data)) {
    localStorage.setItem(`cash-counter:${name}`, JSON.stringify(value));
  }
}

describe("moving on from the first version's storage", () => {
  it("brings the tills, the counts, the floats and the settings along", () => {
    storeV1(v1);
    migrateStorage(localStorage);
    reloadStores();

    expect(configStore.get()).toEqual({
      tills: [
        { id: "till-1", name: "Front" },
        { id: "t2", name: "Bar" },
      ],
      safes: [{ id: "safe-1", name: "Office" }],
    });
    expect(cashupStore.get()).toEqual({
      tills: {
        "till-1": {
          rows: {
            "5000": { qty: 3 },
            "50": { qty: 4 },
            "200": { qty: 2, typedTotal: "5" },
          },
          lastUpdated: 1_800_000_000_000,
        },
      },
      safes: {
        "safe-1": {
          rows: { "200": { rolls: 4, loose: 0 }, "2000": { rolls: 0, loose: 15 } },
          others: [{ id: "o1", name: "Vouchers", cents: 3550 }],
          lastUpdated: 1_800_000_000_500,
        },
      },
      floats: { "till-1": 7550 },
    });
    expect(settingsStore.get()).toEqual({
      showWeight: true,
      autoScroll: false,
      theme: "dark",
      accent: "emerald",
      language: "es",
      analytics: false,
      installPutOffAt: null,
    });
  });

  it("turns the history into a line of counts for each till and each safe", () => {
    storeV1({
      history: [
        v1Entry(3 * day, "4", "2"),
        // out of order in storage, and with a broken entry among them
        v1Entry(1 * day, "2", "0"),
        { cashupStates: {} },
        // only the safe changed: no new count of the tills
        v1Entry(2 * day, "2", "2"),
      ],
    });
    migrateStorage(localStorage);
    reloadStores();

    const history = historyStore.get();
    const fifties = (points: { timestamp: number; pieces: Record<string, number> }[] = []) =>
      points.map((point) => [point.timestamp, point.pieces["5000"]]);
    expect(fifties(history.tills["till-1"])).toEqual([
      [1 * day, 2],
      [3 * day, 4],
    ]);
    // t2 held the same single 50 throughout: one count
    expect(fifties(history.tills.t2)).toEqual([[1 * day, 1]]);
    // the safe is first counted on day 2: two rolls of 25 two-euro coins
    expect(history.safes["safe-1"]).toEqual([
      {
        timestamp: 2 * day,
        pieces: expect.objectContaining({ "200": 50, "100": 0 }) as Record<string, number>,
        others: 0,
      },
    ]);
  });

  it("takes everything but the history from version 2, which added all the tills together", () => {
    const v2 = (name: string, value: unknown) =>
      localStorage.setItem(`cash-counter:2:${name}`, JSON.stringify(value));
    v2("cashup", { tills: { "till-1": { rows: { "5000": { qty: 3 } }, lastUpdated: 5 } } });
    v2("history", { tills: [{ timestamp: 1, pieces: { "5000": 3 } }], safes: [] });
    v2("settings", { theme: "dark" });
    storeV1({ history: [v1Entry(1 * day, "2", "0")], settings: { theme: "light" } });

    migrateStorage(localStorage);
    reloadStores();

    expect(cashupStore.get().tills["till-1"]?.rows["5000"]).toEqual({ qty: 3 });
    expect(settingsStore.get().theme).toBe("dark");
    // The history of version 1, which knew each till, rather than version 2's sum.
    expect(historyStore.get().tills["till-1"]?.map((point) => point.pieces["5000"])).toEqual([2]);
    // Version 2's own keys are left as they were.
    expect(localStorage.getItem("cash-counter:2:history")).toContain('"tills":[');
  });

  it("leaves the first version's own keys exactly as they were", () => {
    storeV1(v1);
    migrateStorage(localStorage);

    for (const [name, value] of Object.entries(v1)) {
      expect(localStorage.getItem(`cash-counter:${name}`)).toBe(JSON.stringify(value));
    }
  });

  it("runs once: what this version has stored since is never overwritten", () => {
    storeV1(v1);
    migrateStorage(localStorage);
    reloadStores();
    cashupStore.set((cashup) => ({ ...cashup, floats: { "till-1": 20000 } }));

    migrateStorage(localStorage);
    reloadStores();
    expect(cashupStore.get().floats).toEqual({ "till-1": 20000 });
  });

  it("brings each thing over on its own: what is already here stays, the rest still comes", () => {
    // This version has already stored settings (as it does on its very first run).
    localStorage.setItem(storageKey("settings"), JSON.stringify({ theme: "light" }));
    storeV1(v1);
    migrateStorage(localStorage);
    reloadStores();

    expect(settingsStore.get().theme).toBe("light");
    expect(cashupStore.get().tills["till-1"]?.rows["5000"]).toEqual({ qty: 3 });
    expect(configStore.get().tills[0]?.name).toBe("Front");
  });

  it("does nothing on a fresh install", () => {
    migrateStorage(localStorage);
    expect(localStorage.length).toBe(0);
  });

  it("brings over what there is when only part was ever stored", () => {
    storeV1({ settings: v1.settings });
    migrateStorage(localStorage);
    expect(localStorage.getItem(storageKey("settings"))).not.toBeNull();
    expect(localStorage.getItem(storageKey("cashup"))).toBeNull();
    expect(localStorage.getItem(storageKey("config"))).toBeNull();
  });

  it("copes with storage that is damaged or cannot be used", () => {
    localStorage.setItem("cash-counter:cashup", "{not json");
    localStorage.setItem("cash-counter:history", '"nonsense"');
    expect(() => migrateStorage(localStorage)).not.toThrow();
    reloadStores();
    expect(cashupStore.get()).toEqual({ tills: {}, safes: {}, floats: {} });
    expect(historyStore.get()).toEqual({ tills: {}, safes: {} });

    const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    expect(() => migrateStorage(localStorage)).not.toThrow();
    getItem.mockRestore();
  });

  it("makes sense of odd values rather than failing on them", () => {
    const moved = fromV1({
      cashup: {
        tills: { a: { inputs: { "50": { qty: 3, total: 150 }, nonsense: { qty: "1" } } }, b: 7 },
        safes: { s: { inputs: "x", others: [{ name: "No id", value: 12 }, "x"] } },
        floatAmounts: { a: "lots", b: 50 },
      },
    });
    expect(moved.cashup).toEqual({
      tills: { a: { rows: { "5000": { qty: 3 } }, lastUpdated: undefined } },
      safes: {
        s: {
          rows: {},
          others: [{ id: "other-0", name: "No id", cents: 1200 }],
          lastUpdated: undefined,
        },
      },
      floats: { b: 5000 },
    });
  });
});
