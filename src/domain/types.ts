/** What the app keeps: the tills and safes that exist, what was counted in them, and settings. */

import type { AccentId } from "../styles/accents";
import type { Cents } from "./money";
import type { OtherItem, SafeRows } from "./safe";
import type { TillRows } from "./till";

/** A till or a safe the user has set up. */
export interface Item {
  id: string;
  name: string;
}

/** The tills and safes the user has set up. */
export interface Config {
  tills: Item[];
  safes: Item[];
}

export interface TillCount {
  rows: TillRows;
  lastUpdated: number;
}

export interface SafeCount {
  rows: SafeRows;
  others: OtherItem[];
  lastUpdated: number;
}

/** Everything that has been counted, filed under the id of its till or safe. */
export interface Cashup {
  tills: Record<string, TillCount>;
  safes: Record<string, SafeCount>;
  /**
   * The float each till is meant to keep, once the user has changed it from the default.
   * A setting rather than a count, but kept here so that changing it does not save the list
   * of tills (which until then follows the app's language).
   */
  floats: Record<string, Cents>;
}

export type ThemePreference = "system" | "light" | "dark";

export interface Settings {
  showWeight: boolean;
  autoScroll: boolean;
  theme: ThemePreference;
  accent: AccentId;
  /** null = follow the browser's language. */
  language: string | null;
  /** Usage statistics: allowed, refused, or null = not asked yet. */
  analytics: boolean | null;
  /** When the offer to install the app was last put off; null = never. */
  installPutOffAt: number | null;
}

/** The two lists the app is made of. */
export type ScreenType = "tills" | "safes";
