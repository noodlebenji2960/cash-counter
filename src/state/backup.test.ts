import { describe, expect, it } from "vitest";
import { addTill, renameTill, setFloat, setSafeRow, setTillRow, updateSettings } from "./actions";
import {
  backupFileName,
  createBackup,
  deleteEverything,
  readBackup,
  restoreBackup,
  type BackupReading,
} from "./backup";
import { cashupStore, configStore, historyStore, reloadStores, settingsStore } from "./stores";
import { SCHEMA, storageKey } from "./storageKeys";

/** Count something, name something, change a setting: a browser worth backing up. */
function useTheApp(): void {
  renameTill("till-1", "Front");
  addTill();
  setTillRow("till-1", "5000", { qty: 3 });
  setFloat("till-1", 7500);
  setSafeRow("safe-1", "200", { rolls: 4, loose: 1 });
  updateSettings({ showWeight: true, theme: "dark", language: "es", analytics: true });
}

const good = (reading: BackupReading) => {
  if (!reading.ok) throw new Error(`not read: ${reading.reason}`);
  return reading;
};

describe("a backup", () => {
  it("holds everything the app keeps, and says which shape it is in", () => {
    useTheApp();
    const backup = createBackup(new Date("2026-12-05T10:00:00Z"));

    expect(backup).toMatchObject({
      app: "cash-counter",
      schema: SCHEMA,
      savedAt: "2026-12-05T10:00:00.000Z",
      config: configStore.get(),
      cashup: cashupStore.get(),
      history: historyStore.get(),
    });
  });

  it("leaves out whether statistics are allowed: that answer belongs to one device", () => {
    useTheApp();
    expect(createBackup().settings).toEqual({
      showWeight: true,
      autoScroll: false,
      theme: "dark",
      accent: "emerald",
      language: "es",
    });
  });

  it("is named after the app and the day", () => {
    expect(backupFileName(new Date(2026, 11, 5, 23, 30))).toBe("cash-counter-2026-12-05.json");
    expect(backupFileName(new Date(2027, 0, 9))).toBe("cash-counter-2027-01-09.json");
  });
});

describe("restoring a backup", () => {
  it("puts everything back, on a browser that has been used for something else since", () => {
    useTheApp();
    const file = JSON.stringify(createBackup(new Date("2026-12-05T10:00:00Z")));
    const before = {
      config: configStore.get(),
      cashup: cashupStore.get(),
      history: historyStore.get(),
    };

    deleteEverything();
    setTillRow("till-2", "1000", { qty: 9 });
    updateSettings({ theme: "light", language: null, analytics: false });

    const reading = good(readBackup(file));
    expect(reading.savedAt).toBe(Date.parse("2026-12-05T10:00:00Z"));
    restoreBackup(reading);

    expect(configStore.get()).toEqual(before.config);
    expect(cashupStore.get()).toEqual(before.cashup);
    expect(historyStore.get()).toEqual(before.history);
    // Settings come back too, except this device's own answer about statistics.
    expect(settingsStore.get()).toMatchObject({ theme: "dark", language: "es", analytics: false });

    // And it is in storage, not just on screen.
    reloadStores();
    expect(cashupStore.get()).toEqual(before.cashup);
  });

  it("repairs what it can in a file that has been edited by hand", () => {
    const reading = good(
      readBackup(
        JSON.stringify({
          app: "cash-counter",
          schema: SCHEMA,
          config: { tills: [{ id: "a", name: "Only" }], safes: [] },
          cashup: { tills: { a: { rows: { "5000": { qty: "three" } } } } },
        }),
      ),
    );
    expect(reading.config.tills).toEqual([{ id: "a", name: "Only" }]);
    expect(reading.config.safes).toHaveLength(1); // there is always one
    expect(reading.cashup.tills.a?.rows["5000"]).toEqual({ qty: 0 });
    expect(reading.history).toEqual({ tills: {}, safes: {} });
    expect(reading.savedAt).toBeUndefined();
  });

  it.each([
    ["not JSON at all", "{nope"],
    ["some other JSON", '{"hello":"world"}'],
    ["a list", "[1,2,3]"],
    ["another app's file", JSON.stringify({ app: "something-else", schema: SCHEMA })],
    ["a backup with nothing in it", JSON.stringify({ app: "cash-counter", schema: SCHEMA })],
    ["an older shape nobody could have saved", JSON.stringify({ app: "cash-counter", schema: 1 })],
  ])("refuses %s", (_what, text) => {
    expect(readBackup(text)).toEqual({ ok: false, reason: "unreadable" });
  });

  it("reads a backup saved by the previous version, without its history", () => {
    const reading = good(
      readBackup(
        JSON.stringify({
          app: "cash-counter",
          schema: 2,
          config: { tills: [{ id: "a", name: "Front" }], safes: [{ id: "s", name: "Back" }] },
          cashup: { tills: { a: { rows: { "5000": { qty: 3 } } } } },
          // all the tills added together, which cannot be taken apart
          history: { tills: [{ timestamp: 1, pieces: { "5000": 3 } }], safes: [] },
        }),
      ),
    );
    expect(reading.config.tills).toEqual([{ id: "a", name: "Front" }]);
    expect(reading.cashup.tills.a?.rows["5000"]).toEqual({ qty: 3 });
    expect(reading.history).toEqual({ tills: {}, safes: {} });
  });

  it("says so when the backup comes from a newer version of the app", () => {
    const text = JSON.stringify({ ...createBackup(), schema: SCHEMA + 1 });
    expect(readBackup(text)).toEqual({ ok: false, reason: "newer" });
  });
});

describe("deleting everything", () => {
  it("forgets the tills, the counts and the history, and keeps the settings", () => {
    useTheApp();
    deleteEverything();

    expect(configStore.get().tills.map((till) => till.name)).toEqual([
      "Till 1",
      "Till 2",
      "Till 3",
    ]);
    expect(cashupStore.get()).toEqual({ tills: {}, safes: {}, floats: {} });
    expect(historyStore.get()).toEqual({ tills: {}, safes: {} });
    expect(settingsStore.get()).toMatchObject({ theme: "dark", analytics: true });
    expect(localStorage.getItem(storageKey("cashup"))).toBeNull();
  });

  it("also forgets what an earlier version of the app left behind", () => {
    localStorage.setItem("cash-counter:cashup", '{"tills":{}}');
    localStorage.setItem("cash-counter:history", "[]");
    deleteEverything();
    expect(localStorage.getItem("cash-counter:cashup")).toBeNull();
    expect(localStorage.getItem("cash-counter:history")).toBeNull();
  });
});
