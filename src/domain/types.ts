/** What the user typed for one denomination in a till. Amounts are kept as typed strings. */
export interface TillInput {
  qty: string;
  total: string;
  /** Grams; only present for denominations that can be weighed. */
  weight?: string;
}

/** Keyed by the denomination's face value ("0.5", "20"…). */
export type TillInputs = Record<string, TillInput>;

/** What the user typed for one denomination in a safe. */
export interface SafeInput {
  rolls: string;
  loose: string;
}

export type SafeInputs = Record<string, SafeInput>;

/** A free-form line in a safe (vouchers, foreign cash…). */
export interface OtherEntry {
  id: string;
  name: string;
  value: string;
}

export interface TillEntry {
  inputs: TillInputs;
  lastUpdated: number;
}

export interface SafeEntry {
  inputs: SafeInputs;
  others: OtherEntry[];
  lastUpdated: number;
}

/** Everything that has been counted, keyed by till or safe id. */
export interface CashupStates {
  tills: Record<string, TillEntry>;
  safes: Record<string, SafeEntry>;
  /** Float target per till id, once the user has changed it from the default. */
  floatAmounts: Record<string, number>;
}

export interface Till {
  id: string;
  name: string;
  defaultFloat: number;
}

export interface Safe {
  id: string;
  name: string;
}

/** The tills and safes the user has set up. */
export interface Config {
  tills: Till[];
  safes: Safe[];
}

export type ThemePreference = "system" | "light" | "dark";

export interface Settings {
  showWeight: boolean;
  autoScroll: boolean;
  theme: ThemePreference;
  /** null = follow the browser's language. */
  language: string | null;
  /** Usage statistics: allowed, refused, or null = not asked yet. */
  analytics: boolean | null;
}

/** One point in the history: everything counted at that moment. */
export interface HistoryEntry {
  timestamp: number;
  cashupStates: CashupStates;
}

export type ScreenType = "tills" | "safe";
