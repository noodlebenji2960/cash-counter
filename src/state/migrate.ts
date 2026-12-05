/**
 * Brings over what an earlier version of the app stored: each thing once, when this version
 * has nothing of its own under that name yet, from the newest version that has it. It only
 * ever reads the old keys.
 *
 * Version 1 kept every figure as typed text, filed denominations under their face value
 * ("0.5"), put the floats in with the counts in euros, and recorded a full copy of
 * everything as each history entry.
 *
 * Version 2 had today's shapes, except that its history added all the tills together (and
 * all the safes), which cannot be taken apart again. Its history is left where it is, and the
 * history of version 1, which knew each till, is brought over instead where there is one.
 */

import { denominations } from "../domain/currency";
import { isEmptyPoint, recordPoint, type CountPoint, type History } from "../domain/history";
import { parseCents, parseQty } from "../domain/money";
import { safePieces, type OtherItem, type SafeRows } from "../domain/safe";
import { tillPieces, type TillRows } from "../domain/till";
import { STORE_NAMES, storageKey, type StoreName } from "./storageKeys";

type Stored = Partial<Record<StoreName, unknown>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const records = (value: unknown): [string, Record<string, unknown>][] =>
  isRecord(value)
    ? Object.entries(value).filter((entry): entry is [string, Record<string, unknown>] =>
        isRecord(entry[1]),
      )
    : [];

const asText = (value: unknown): string =>
  typeof value === "string" ? value : typeof value === "number" ? String(value) : "";

/** Version 1 filed denominations under their value in euros: "0.5" is the 50c coin. */
const centsOf = (euros: string): number => Math.round(parseFloat(euros) * 100);

function tillRowsFromV1(inputs: unknown): TillRows {
  const rows: TillRows = {};
  for (const [euros, input] of records(inputs)) {
    const cents = centsOf(euros);
    if (!Number.isFinite(cents)) continue;
    const qty = parseQty(asText(input.qty));
    const total = asText(input.total);
    // A total that never matched its pieces comes along as typed, so the row still says so.
    const mismatch = parseCents(total) > 0 && parseCents(total) !== qty * cents;
    if (qty > 0 || mismatch) rows[String(cents)] = mismatch ? { qty, typedTotal: total } : { qty };
  }
  return rows;
}

function safeRowsFromV1(inputs: unknown): SafeRows {
  const rows: SafeRows = {};
  for (const [euros, input] of records(inputs)) {
    const cents = centsOf(euros);
    const row = { rolls: parseQty(asText(input.rolls)), loose: parseQty(asText(input.loose)) };
    if (Number.isFinite(cents) && (row.rolls > 0 || row.loose > 0)) rows[String(cents)] = row;
  }
  return rows;
}

function othersFromV1(others: unknown): OtherItem[] {
  if (!Array.isArray(others)) return [];
  return others.filter(isRecord).map((item, index) => ({
    id: asText(item.id) || `other-${index}`,
    name: asText(item.name),
    cents: parseCents(asText(item.value)),
  }));
}

function cashupFromV1(old: unknown) {
  const source = isRecord(old) ? old : {};
  return {
    tills: Object.fromEntries(
      records(source.tills).map(([id, till]) => [
        id,
        { rows: tillRowsFromV1(till.inputs), lastUpdated: till.lastUpdated },
      ]),
    ),
    safes: Object.fromEntries(
      records(source.safes).map(([id, safe]) => [
        id,
        {
          rows: safeRowsFromV1(safe.inputs),
          others: othersFromV1(safe.others),
          lastUpdated: safe.lastUpdated,
        },
      ]),
    ),
    floats: Object.fromEntries(
      Object.entries(isRecord(source.floatAmounts) ? source.floatAmounts : {})
        .filter((entry): entry is [string, number] => typeof entry[1] === "number")
        .map(([id, euros]) => [id, Math.round(euros * 100)]),
    ),
  };
}

/** Add a point to an item's line, unless the item was never counted until then. */
function addPoint(lines: Record<string, CountPoint[]>, id: string, point: CountPoint): void {
  const points = lines[id] ?? [];
  if (points.length === 0 && isEmptyPoint(point)) return;
  // Version 1 kept every keystroke's entry: join those of one count, as the app does now.
  lines[id] = recordPoint(points, point);
}

/** Each entry of version 1 held everything; each till and safe gets its own line from them. */
function historyFromV1(old: unknown): History {
  const history: History = { tills: {}, safes: {} };
  const entries = (Array.isArray(old) ? old : [])
    .filter(isRecord)
    .filter((entry) => typeof entry.timestamp === "number" && Number.isFinite(entry.timestamp))
    .sort((a, b) => (a.timestamp as number) - (b.timestamp as number));

  for (const entry of entries) {
    const timestamp = entry.timestamp as number;
    const { tills, safes } = cashupFromV1(entry.cashupStates);
    for (const [id, till] of Object.entries(tills)) {
      addPoint(history.tills, id, {
        timestamp,
        pieces: tillPieces(till.rows, denominations),
        others: 0,
      });
    }
    for (const [id, safe] of Object.entries(safes)) {
      addPoint(history.safes, id, {
        timestamp,
        pieces: Object.fromEntries(
          denominations.map((d) => [String(d.cents), safePieces(d, safe.rows[String(d.cents)])]),
        ),
        others: safe.others.reduce((sum, item) => sum + item.cents, 0),
      });
    }
  }
  return history;
}

/** Everything version 1 stored, in the shapes this version reads. */
export function fromV1(old: Stored): Stored {
  return {
    // The list of tills and safes only lost a field nobody could change.
    config: old.config,
    cashup: old.cashup === undefined ? undefined : cashupFromV1(old.cashup),
    history: old.history === undefined ? undefined : historyFromV1(old.history),
    settings: old.settings,
  };
}

function readJson(storage: Storage, key: string): unknown {
  try {
    const text = storage.getItem(key);
    return text === null ? undefined : JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** What version 2 stored, in the shapes this version reads: all of it but the history. */
export function fromV2(old: Stored): Stored {
  return { ...old, history: undefined };
}

/** Fill each of this version's keys from an earlier version's, unless it is already there. */
export function migrateStorage(storage: Storage): void {
  try {
    const missing = STORE_NAMES.filter((name) => storage.getItem(storageKey(name)) === null);
    const read = (schema: number): Stored =>
      Object.fromEntries(
        missing.map((name) => [name, readJson(storage, storageKey(name, schema))]),
      );
    const fromTwo = fromV2(read(2));
    const fromOne = fromV1(read(1));

    for (const name of missing) {
      const value = fromTwo[name] ?? fromOne[name];
      if (value !== undefined) storage.setItem(storageKey(name), JSON.stringify(value));
    }
  } catch {
    // Storage is blocked or full: the app starts empty, and the old keys are still there.
  }
}
