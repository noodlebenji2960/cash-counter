/**
 * Where things are kept in localStorage.
 *
 * The shape of what is stored has a version number. A new shape gets new keys
 * ("cash-counter:2:config") and a step in migrate.ts that fills them from the old ones,
 * which are left as they were: a copy of the app that has not updated yet keeps working, and
 * nothing is lost if a migration turns out wrong.
 */

/** Pages sites of one account share an origin, so the keys carry the app's name. */
export const STORAGE_PREFIX = "cash-counter:";

/**
 * 1: everything as typed text. 2: counts in cents and pieces. 3: a history line for each till
 * and each safe, where 2 kept one for all tills together.
 */
export const SCHEMA = 3;

export const STORE_NAMES = ["config", "cashup", "history", "settings"] as const;
export type StoreName = (typeof STORE_NAMES)[number];

/** The first version had no number in its keys. */
export const storageKey = (name: StoreName, schema: number = SCHEMA): string =>
  schema === 1 ? `${STORAGE_PREFIX}${name}` : `${STORAGE_PREFIX}${schema}:${name}`;
