import { describe, expect, it, vi } from "vitest";
import { SESSION_GAP } from "../domain/history";
import {
  addSafe,
  addTill,
  clearSafe,
  clearTill,
  createDefaultInputs,
  removeSafe,
  removeTill,
  renameTill,
  setFloatAmount,
  setSafeInput,
  setSafeOthers,
  setTillInput,
  updateSettings,
} from "./actions";
import { createPersistentStore } from "./persistentStore";
import {
  STORAGE_PREFIX,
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

const stored = (name: string): unknown =>
  JSON.parse(localStorage.getItem(STORAGE_PREFIX + name) ?? "null");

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

  it("keeps working when storage refuses to save", () => {
    const store = counter();
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    store.set(3);
    setItem.mockRestore();
    expect(store.get()).toBe(3);
  });
});

describe("parsers", () => {
  it("gives a fresh install three tills and a safe", () => {
    const config = parseConfig(undefined);
    expect(config.tills.map((till) => till.name)).toEqual(["Till 1", "Till 2", "Till 3"]);
    expect(config.safes.map((safe) => safe.name)).toEqual(["Office"]);
    expect(config.tills[0]?.defaultFloat).toBe(100);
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
        a: { inputs: { "50": { qty: 2, total: "100.00" }, "20": "oops" }, lastUpdated: "x" },
      },
      safes: { s: { inputs: { "2": { rolls: "1" } } }, broken: null },
      floatAmounts: { a: 150, b: "lots", c: -1 },
    });
    expect(cashup.tills.a).toEqual({
      inputs: { "50": { qty: "2", total: "100.00" } },
      lastUpdated: 0,
    });
    expect(cashup.safes).toEqual({
      s: { inputs: { "2": { rolls: "1", loose: "" } }, others: [], lastUpdated: 0 },
    });
    expect(cashup.floatAmounts).toEqual({ a: 150 });
  });

  it("returns an empty count for anything that is not one", () => {
    expect(parseCashup("nonsense")).toEqual({ tills: {}, safes: {}, floatAmounts: {} });
  });

  it("sorts history by time and drops entries without one", () => {
    const history = parseHistory([{ timestamp: 20 }, { nope: true }, { timestamp: 10 }, "x"]);
    expect(history.map((entry) => entry.timestamp)).toEqual([10, 20]);
    expect(parseHistory({})).toEqual([]);
  });

  it("falls back to default settings one by one", () => {
    expect(parseSettings({ showWeight: true, theme: "neon", language: 5 })).toEqual({
      showWeight: true,
      autoScroll: false,
      theme: "system",
      language: null,
      analytics: null,
    });
  });
});

describe("counting actions", () => {
  it("saves what is typed into a till, with the time", () => {
    setTillInput("till-1", 50, { qty: "2", total: "100.00" });
    setTillInput("till-1", 0.5, { qty: "4", total: "2.00", weight: "31.2" });

    const till = cashupStore.get().tills["till-1"];
    expect(till?.inputs).toEqual({
      "50": { qty: "2", total: "100.00" },
      "0.5": { qty: "4", total: "2.00", weight: "31.2" },
    });
    expect(till?.lastUpdated).toBeGreaterThan(0);
    expect(stored("cashup")).toEqual(cashupStore.get());
  });

  it("keeps a safe's other items when its coins change, and the other way round", () => {
    setSafeOthers("safe-1", [{ id: "o1", name: "Vouchers", value: "35.5" }]);
    setSafeInput("safe-1", 2, { rolls: "4", loose: "" });
    setSafeOthers("safe-1", [{ id: "o1", name: "Vouchers", value: "40" }]);

    expect(cashupStore.get().safes["safe-1"]).toMatchObject({
      inputs: { "2": { rolls: "4", loose: "" } },
      others: [{ id: "o1", name: "Vouchers", value: "40" }],
    });
  });

  it("clears a till back to every denomination at zero", () => {
    setTillInput("till-1", 50, { qty: "2", total: "100.00" });
    clearTill("till-1");
    expect(cashupStore.get().tills["till-1"]?.inputs).toEqual(createDefaultInputs());
  });

  it("clears a safe's coins and its other items", () => {
    setSafeInput("safe-1", 2, { rolls: "4", loose: "" });
    setSafeOthers("safe-1", [{ id: "o1", name: "Vouchers", value: "40" }]);
    clearSafe("safe-1");
    expect(cashupStore.get().safes["safe-1"]).toMatchObject({ inputs: {}, others: [] });
  });

  it("remembers a float per till", () => {
    setFloatAmount("till-2", 150);
    expect(cashupStore.get().floatAmounts).toEqual({ "till-2": 150 });
  });

  it("survives a reload", () => {
    setTillInput("till-1", 50, { qty: "2", total: "100.00" });
    updateSettings({ showWeight: true, theme: "dark" });
    reloadStores();
    expect(cashupStore.get().tills["till-1"]?.inputs["50"]?.qty).toBe("2");
    expect(settingsStore.get()).toMatchObject({ showWeight: true, theme: "dark" });
  });
});

describe("history recording", () => {
  it("keeps one point for a count, however many keys were pressed", () => {
    setTillInput("till-1", 50, { qty: "1", total: "50.00" });
    setTillInput("till-1", 50, { qty: "12", total: "600.00" });
    setTillInput("till-1", 20, { qty: "3", total: "60.00" });

    const history = historyStore.get();
    expect(history).toHaveLength(1);
    expect(history[0]?.cashupStates).toEqual(cashupStore.get());
  });

  it("starts a new point for the next count", () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 5, 23, 0) });
    setTillInput("till-1", 50, { qty: "1", total: "50.00" });
    vi.advanceTimersByTime(SESSION_GAP + 1000);
    setTillInput("till-1", 50, { qty: "2", total: "100.00" });
    vi.useRealTimers();

    expect(historyStore.get()).toHaveLength(2);
  });
});

describe("setting up tills and safes", () => {
  it("adds a till with the next free name and the default float", () => {
    addTill();
    const tills = configStore.get().tills;
    expect(tills).toHaveLength(4);
    expect(tills[3]).toMatchObject({ name: "Till 4", defaultFloat: 100 });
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
    expect(configStore.get().safes.map((safe) => safe.name)).toEqual(["Office", "Safe 2"]);
    expect(configStore.get().tills[0]?.name).toBe("Front");
  });

  it("removes a till together with its count and float", () => {
    setTillInput("till-2", 50, { qty: "2", total: "100.00" });
    setFloatAmount("till-2", 150);
    removeTill("till-2");

    expect(configStore.get().tills.map((till) => till.id)).toEqual(["till-1", "till-3"]);
    expect(cashupStore.get().tills["till-2"]).toBeUndefined();
    expect(cashupStore.get().floatAmounts["till-2"]).toBeUndefined();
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
    setSafeInput(added.id, 2, { rolls: "1", loose: "" });
    removeSafe(added.id);
    expect(configStore.get().safes).toHaveLength(1);
    expect(cashupStore.get().safes[added.id]).toBeUndefined();
  });
});
