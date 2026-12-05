/**
 * Brings over what an earlier version of the app stored: each thing once, when this version
 * has nothing of its own under that name yet. It only ever reads the old keys.
 *
 * Version 1 kept every figure as typed text, filed denominations under their face value
 * ("0.5"), put the floats in with the counts in euros, and recorded a full copy of
 * everything as each history entry.
 */

import { denominations } from "../domain/currency";
import { sameCents, samePieces, type History } from "../domain/history";
import { parseCents, parseQty, type Pieces } from "../domain/money";
import { safeTotals, type OtherItem, type SafeRows } from "../domain/safe";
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

/**
 * Version 1 added an entry for every kind of change, so the same count often appears several
 * times in a row. Each line keeps only the entries where its own figure moved.
 */
function historyFromV1(old: unknown): History {
  const history: History = { tills: [], safes: [] };
  const entries = (Array.isArray(old) ? old : [])
    .filter(isRecord)
    .filter((entry) => typeof entry.timestamp === "number" && Number.isFinite(entry.timestamp))
    .sort((a, b) => (a.timestamp as number) - (b.timestamp as number));

  for (const entry of entries) {
    const timestamp = entry.timestamp as number;
    const { tills, safes } = cashupFromV1(entry.cashupStates);

    const pieces: Pieces = {};
    for (const till of Object.values(tills)) {
      for (const [key, qty] of Object.entries(tillPieces(till.rows, denominations))) {
        pieces[key] = (pieces[key] ?? 0) + qty;
      }
    }
    const cents = Object.values(safes).reduce(
      (sum, safe) => sum + safeTotals(safe.rows, safe.others, denominations).grandTotal,
      0,
    );

    const lastTills = history.tills[history.tills.length - 1];
    if (!lastTills || !samePieces(lastTills, { timestamp, pieces })) {
      history.tills.push({ timestamp, pieces });
    }
    const lastSafes = history.safes[history.safes.length - 1];
    // A safe that was never counted has no history; one emptied later does.
    if (lastSafes ? !sameCents(lastSafes, { timestamp, cents }) : cents > 0) {
      history.safes.push({ timestamp, cents });
    }
  }
  return history;
}

/** Everything version 1 stored, in the shape this version reads. */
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

/** Fill each of this version's keys from the previous version's, unless it is already there. */
export function migrateStorage(storage: Storage): void {
  try {
    const old: Stored = {};
    for (const name of STORE_NAMES) {
      if (storage.getItem(storageKey(name)) === null) {
        old[name] = readJson(storage, storageKey(name, 1));
      }
    }
    for (const [name, value] of Object.entries(fromV1(old))) {
      if (value !== undefined) {
        storage.setItem(storageKey(name as StoreName), JSON.stringify(value));
      }
    }
  } catch {
    // Storage is blocked or full: the app starts empty, and the old keys are still there.
  }
}
