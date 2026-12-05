import { describe, expect, it, vi } from "vitest";
import { SESSION_GAP } from "../domain/history";
import i18n from "../i18n";
import {
  addSafe,
  addTill,
  clearSafe,
  clearTill,
  removeSafe,
  removeTill,
  renameSafe,
  renameTill,
  setFloat,
  setSafeOthers,
  setSafeRow,
  setTillRow,
  updateSettings,
} from "./actions";
import { createPersistentStore, saveFailed } from "./persistentStore";
import {
  MAX_FLOAT,
  cashupStore,
  configStore,
  defaultConfig,
  historyStore,
  parseCashup,
  parseConfig,
  parseHistory,
  parseSettings,
  reloadStores,
  settingsStore,
} from "./stores";
import { storageKey } from "./storageKeys";

const stored = (name: "config" | "cashup" | "history" | "settings"): unknown =>
  JSON.parse(localStorage.getItem(storageKey(name)) ?? "null");

/** What the history says all the tills held at each count, in cents of 50-euro notes only. */
/** What till-1's line says it held at each count, in 50-euro notes. */
const tillPoints = (id = "till-1") =>
  (historyStore.get().tills[id] ?? []).map((point) => point.pieces["5000"]);

describe("createPersistentStore", () => {
  const counter = () =>
    createPersistentStore("test:n", (raw) => (typeof raw === "number" ? raw : 0));

  it("starts from the parser's default and writes changes to storage", () => {
    const store = counter();
    expect(store.get()).toBe(0);
    store.set(5);
    expect(localStorage.getItem("test:n")).toBe("5");
  });

  it("applies each update to the latest value, never a stale one", () => {
    const store = counter();
    store.set((n) => n + 1);
    store.set((n) => n + 1);
    expect(store.get()).toBe(2);
  });

  it("tells subscribers about changes, and stops when they unsubscribe", () => {
    const store = counter();
    const listener = vi.fn<() => void>();
    const unsubscribe = store.subscribe(listener);
    store.set(1);
    store.set(1); // same value: nothing to tell
    unsubscribe();
    store.set(2);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("falls back to the default when storage holds something unreadable", () => {
    localStorage.setItem("test:n", "{not json");
    expect(counter().get()).toBe(0);
  });

  it("picks up a change made in another tab", () => {
    const store = counter();
    expect(store.get()).toBe(0);
    localStorage.setItem("test:n", "7");
    window.dispatchEvent(new StorageEvent("storage", { key: "test:n" }));
    expect(store.get()).toBe(7);
  });

  it("keeps working when storage refuses to save, and says so until a save gets through", () => {
    const store = counter();
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(saveFailed()).toBe(false);
    store.set(3);
    expect(store.get()).toBe(3);
    expect(saveFailed()).toBe(true);

    setItem.mockRestore();
    store.set(4);
    expect(saveFailed()).toBe(false);
    expect(localStorage.getItem("test:n")).toBe("4");
  });
});

describe("parsers", () => {
  it("gives a fresh install three tills and a safe", () => {
    const config = parseConfig(undefined);
    expect(config.tills.map((till) => till.name)).toEqual(["Till 1", "Till 2", "Till 3"]);
    expect(config.safes.map((safe) => safe.name)).toEqual(["Safe 1"]);
  });

  it("keeps the default ids fixed, so first counts survive a reload", () => {
    expect(defaultConfig().tills.map((till) => till.id)).toEqual(
      parseConfig(null).tills.map((till) => till.id),
    );
  });

  it("drops broken tills but never ends up with none", () => {
    const config = parseConfig({
      tills: [{ name: "no id" }, 7],
      safes: [{ id: "s", name: "Back" }],
    });
    expect(config.tills).toHaveLength(3); // the defaults
    expect(config.safes).toEqual([{ id: "s", name: "Back" }]);
  });

  it("repairs a damaged count instead of throwing", () => {
    const cashup = parseCashup({
      tills: {
        a: {
          rows: {
            "5000": { qty: 2, typedWeight: 7 },
            "2000": "oops",
            "200": { qty: -3, typedTotal: "5" },
            "100": { qty: 2.9 },
          },
          lastUpdated: "x",
        },
      },
      safes: {
        s: { rows: { "200": { rolls: 1 } }, others: [{ name: "Vouchers", cents: 3550 }, 9] },
        broken: null,
      },
      floats: { a: 15000, b: "lots", c: -1, d: MAX_FLOAT * 2 },
    });
    expect(cashup.tills.a).toEqual({
      rows: { "5000": { qty: 2 }, "200": { qty: 0, typedTotal: "5" }, "100": { qty: 2 } },
      lastUpdated: 0,
    });
    expect(cashup.safes).toEqual({
      s: {
        rows: { "200": { rolls: 1, loose: 0 } },
        others: [{ id: "other-0", name: "Vouchers", cents: 3550 }],
        lastUpdated: 0,
      },
    });
    expect(cashup.floats).toEqual({ a: 15000, d: MAX_FLOAT });
  });

  it("returns an empty count for anything that is not one", () => {
    expect(parseCashup("nonsense")).toEqual({ tills: {}, safes: {}, floats: {} });
  });

  it("sorts each line of the history by time and drops points without one", () => {
    const history = parseHistory({
      tills: {
        "till-1": [{ timestamp: 20, pieces: { "5000": 1, "100": "x" } }, { nope: true }, "x"],
        broken: "x",
      },
      safes: {
        "safe-1": [
          { timestamp: 30, pieces: {}, others: 500 },
          { timestamp: 10, pieces: { "200": 3 }, others: -1 },
        ],
      },
    });
    expect(history.tills).toEqual({
      "till-1": [{ timestamp: 20, pieces: { "5000": 1, "100": 0 }, others: 0 }],
    });
    expect(history.safes["safe-1"]).toEqual([
      { timestamp: 10, pieces: { "200": 3 }, others: 0 },
      { timestamp: 30, pieces: {}, others: 500 },
    ]);
  });

  it("has no history for anything that is not one", () => {
    expect(parseHistory([])).toEqual({ tills: {}, safes: {} });
    expect(parseHistory({ tills: "x" })).toEqual({ tills: {}, safes: {} });
  });

  it("falls back to default settings one by one", () => {
    expect(parseSettings({ showWeight: true, theme: "neon", accent: "lime", language: 5 })).toEqual(
      {
        showWeight: true,
        autoScroll: false,
        theme: "system",
        accent: "emerald",
        language: null,
        analytics: null,
        installPutOffAt: null,
      },
    );
  });
});

describe("counting actions", () => {
  it("saves what is counted in a till, with the time", () => {
    setTillRow("till-1", "5000", { qty: 2 });
    setTillRow("till-1", "50", { qty: 4, typedWeight: "31.2" });

    const till = cashupStore.get().tills["till-1"];
    expect(till?.rows).toEqual({ "5000": { qty: 2 }, "50": { qty: 4, typedWeight: "31.2" } });
    expect(till?.lastUpdated).toBeGreaterThan(0);
    expect(stored("cashup")).toEqual(cashupStore.get());
  });

  it("keeps a safe's other items when its coins change, and the other way round", () => {
    setSafeOthers("safe-1", [{ id: "o1", name: "Vouchers", cents: 3550 }]);
    setSafeRow("safe-1", "200", { rolls: 4, loose: 0 });
    setSafeOthers("safe-1", [{ id: "o1", name: "Vouchers", cents: 4000 }]);

    expect(cashupStore.get().safes["safe-1"]).toMatchObject({
      rows: { "200": { rolls: 4, loose: 0 } },
      others: [{ id: "o1", name: "Vouchers", cents: 4000 }],
    });
  });

  it("clears a till back to nothing counted", () => {
    setTillRow("till-1", "5000", { qty: 2 });
    clearTill("till-1");
    expect(cashupStore.get().tills["till-1"]?.rows).toEqual({});
  });

  it("clears a safe's coins and its other items", () => {
    setSafeRow("safe-1", "200", { rolls: 4, loose: 0 });
    setSafeOthers("safe-1", [{ id: "o1", name: "Vouchers", cents: 4000 }]);
    clearSafe("safe-1");
    expect(cashupStore.get().safes["safe-1"]).toMatchObject({ rows: {}, others: [] });
  });

  it("remembers a float per till, and ignores one that cannot be meant", () => {
    setFloat("till-2", 15000);
    setFloat("till-2", MAX_FLOAT + 1);
    setFloat("till-2", -1);
    setFloat("till-2", Number.NaN);
    expect(cashupStore.get().floats).toEqual({ "till-2": 15000 });
  });

  it("survives a reload", () => {
    setTillRow("till-1", "5000", { qty: 2 });
    updateSettings({ showWeight: true, theme: "dark" });
    reloadStores();
    expect(cashupStore.get().tills["till-1"]?.rows["5000"]?.qty).toBe(2);
    expect(settingsStore.get()).toMatchObject({ showWeight: true, theme: "dark" });
  });
});

describe("the history of counts", () => {
  it("keeps one point per till for a count, however many keys were pressed", () => {
    setTillRow("till-1", "5000", { qty: 1 });
    setTillRow("till-1", "5000", { qty: 12 });
    setTillRow("till-2", "5000", { qty: 3 });

    expect(tillPoints("till-1")).toEqual([12]);
    expect(tillPoints("till-2")).toEqual([3]);
    expect(tillPoints("till-3")).toEqual([]);
    expect(stored("history")).toEqual(historyStore.get());
  });

  it("starts a new point for the next count", () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 5, 23, 0) });
    setTillRow("till-1", "5000", { qty: 1 });
    vi.advanceTimersByTime(SESSION_GAP + 1000);
    setTillRow("till-1", "5000", { qty: 2 });
    vi.useRealTimers();

    expect(tillPoints()).toEqual([1, 2]);
  });

  it("keeps a count that is cleared straight afterwards", () => {
    setTillRow("till-1", "5000", { qty: 3 });
    clearTill("till-1");
    expect(tillPoints()).toEqual([3]);
  });

  it("adds no empty count when a till is cleared the next day", () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 5, 23, 0) });
    setTillRow("till-1", "5000", { qty: 3 });
    vi.advanceTimersByTime(20 * 60 * 60 * 1000);
    clearTill("till-1");
    expect(tillPoints()).toEqual([3]);

    // The first figure typed after that starts the new day's count.
    setTillRow("till-1", "5000", { qty: 4 });
    vi.useRealTimers();
    expect(tillPoints()).toEqual([3, 4]);
  });

  it("is left alone by a float or a rename", () => {
    setTillRow("till-2", "5000", { qty: 3 });
    const before = historyStore.get();
    setFloat("till-2", 15000);
    renameTill("till-2", "Bar");
    expect(historyStore.get()).toBe(before);
  });

  it("goes with a till that is removed, and with nothing else", () => {
    setTillRow("till-1", "5000", { qty: 1 });
    setTillRow("till-2", "5000", { qty: 5 });
    removeTill("till-2");
    expect(historyStore.get().tills["till-2"]).toBeUndefined();
    expect(tillPoints("till-1")).toEqual([1]);
  });

  it("does not count a zero typed into a till that was never counted", () => {
    setTillRow("till-1", "5000", { qty: 0 });
    expect(historyStore.get().tills).toEqual({});
  });

  it("keeps a line for each safe, with its pieces and its other items", () => {
    setSafeRow("safe-1", "200", { rolls: 4, loose: 1 }); // 4 × 25 + 1 two-euro coins
    setSafeOthers("safe-1", [{ id: "o1", name: "Vouchers", cents: 3550 }]);
    setTillRow("till-1", "5000", { qty: 1 });

    const [point, ...more] = historyStore.get().safes["safe-1"] ?? [];
    expect(more).toEqual([]);
    expect(point?.pieces["200"]).toBe(101);
    expect(point?.others).toBe(3550);
    expect(tillPoints()).toEqual([1]);
  });

  it("keeps a safe's count when the safe is cleared, and drops it when it is removed", () => {
    setSafeRow("safe-1", "200", { rolls: 4, loose: 0 });
    const before = historyStore.get();
    clearSafe("safe-1");
    expect(historyStore.get()).toBe(before);

    addSafe();
    const added = configStore.get().safes[1]!;
    setSafeRow(added.id, "200", { rolls: 1, loose: 0 });
    removeSafe(added.id);
    expect(historyStore.get().safes[added.id]).toBeUndefined();
    expect(historyStore.get().safes["safe-1"]).toHaveLength(1);
  });

  it("does not count a safe nothing was put in", () => {
    setSafeOthers("safe-1", [{ id: "o1", name: "A note to self", cents: 0 }]);
    expect(historyStore.get().safes).toEqual({});
  });
});

describe("setting up tills and safes", () => {
  it("adds a till with the next free name", () => {
    addTill();
    const tills = configStore.get().tills;
    expect(tills).toHaveLength(4);
    expect(tills[3]?.name).toBe("Till 4");
    expect(new Set(tills.map((till) => till.id)).size).toBe(4);
  });

  it("does not reuse a name that is still taken", () => {
    removeTill("till-2"); // leaves Till 1 and Till 3
    addTill();
    expect(configStore.get().tills.map((till) => till.name)).toEqual([
      "Till 1",
      "Till 3",
      "Till 4",
    ]);
  });

  it("adds and renames", () => {
    addSafe();
    renameTill("till-1", "Front");
    renameSafe("safe-1", "Back office");
    expect(configStore.get().safes.map((safe) => safe.name)).toEqual(["Back office", "Safe 2"]);
    expect(parseSettings({ accent: "cobalt" }).accent).toBe("cobalt");
    expect(configStore.get().tills[0]?.name).toBe("Front");
  });

  it("removes a till together with its count and float", () => {
    setTillRow("till-2", "5000", { qty: 2 });
    setFloat("till-2", 15000);
    removeTill("till-2");

    expect(configStore.get().tills.map((till) => till.id)).toEqual(["till-1", "till-3"]);
    expect(cashupStore.get().tills["till-2"]).toBeUndefined();
    expect(cashupStore.get().floats["till-2"]).toBeUndefined();
  });

  it("always keeps the last till and the last safe", () => {
    removeTill("till-1");
    removeTill("till-2");
    removeTill("till-3");
    removeSafe("safe-1");
    expect(configStore.get().tills).toHaveLength(1);
    expect(configStore.get().safes).toHaveLength(1);
  });

  it("removes a second safe and its count", () => {
    addSafe();
    const added = configStore.get().safes[1]!;
    setSafeRow(added.id, "200", { rolls: 1, loose: 0 });
    removeSafe(added.id);
    expect(configStore.get().safes).toHaveLength(1);
    expect(cashupStore.get().safes[added.id]).toBeUndefined();
  });

  it("names the first tills in the app's language until the user changes them", async () => {
    expect(configStore.get().tills[0]?.name).toBe("Till 1");
    await i18n.changeLanguage("es");
    expect(configStore.get().tills[0]?.name).toBe("Caja 1");

    // Once the list has been saved, the names are the user's and stay put.
    addTill();
    await i18n.changeLanguage("en");
    expect(configStore.get().tills.map((till) => till.name)).toEqual([
      "Caja 1",
      "Caja 2",
      "Caja 3",
      "Caja 4",
    ]);
  });
});
