/**
 * Splitting a counted till into the float that stays in it and the rest, which goes to the
 * bank. The bank gets the largest pieces; the float keeps the change.
 */

import { denomKey, type Denomination } from "./currency";
import type { Cents, Pieces } from "./money";

export interface FloatSplit {
  /** Pieces that stay in the till. */
  float: Pieces;
  /** Pieces that go to the bank. */
  bank: Pieces;
  floatTotal: Cents;
  bankTotal: Cents;
  /**
   * How the float came out: exactly the target; short, because the till holds less than
   * its float; or over, because no choice of these pieces adds up to the target.
   */
  outcome: "exact" | "short" | "over";
}

/**
 * The search below keeps a table with one entry per cent of float. Past this (a float of
 * more than 5,000.00) it is skipped and the simple split stands.
 */
const SEARCH_LIMIT = 500_000;

/** One denomination and how many of it were counted. */
type Stack = { key: string; cents: Cents; count: number };

export function splitFloat(pieces: Pieces, denoms: Denomination[], target: Cents): FloatSplit {
  const wanted = Math.max(0, Math.round(target) || 0);
  const highestFirst: Stack[] = [...denoms]
    .sort((a, b) => b.cents - a.cents)
    .map((d) => ({
      key: denomKey(d),
      cents: d.cents,
      count: Math.max(0, pieces[denomKey(d)] ?? 0),
    }));
  const total = highestFirst.reduce((sum, stack) => sum + stack.count * stack.cents, 0);

  /** The whole answer, from the pieces chosen for the float. */
  const result = (chosen: Pieces): FloatSplit => {
    const float: Pieces = {};
    const bank: Pieces = {};
    let floatTotal = 0;
    for (const { key, cents, count } of highestFirst) {
      const kept = chosen[key] ?? 0;
      float[key] = kept;
      bank[key] = count - kept;
      floatTotal += kept * cents;
    }
    return {
      float,
      bank,
      floatTotal,
      bankTotal: total - floatTotal,
      outcome: floatTotal === wanted ? "exact" : floatTotal < wanted ? "short" : "over",
    };
  };

  // A till that holds no more than its float keeps everything.
  if (total <= wanted) {
    return result(Object.fromEntries(highestFirst.map((stack) => [stack.key, stack.count])));
  }

  // The simple way: send as many of each denomination to the bank as fit, largest first.
  const simple: Pieces = {};
  let toBank = total - wanted;
  for (const { key, cents, count } of highestFirst) {
    const banked = Math.min(count, Math.floor(toBank / cents));
    simple[key] = count - banked;
    toBank -= banked * cents;
  }
  if (toBank === 0) return result(simple);

  // That left the float over its target. Another choice of pieces may still hit it (two 50s
  // and three 20s make a float of 100 only by banking the 20s), so look at every choice.
  return result(nearestFloat(highestFirst, wanted) ?? simple);
}

/**
 * The pieces whose sum is the smallest that reaches `target`, keeping as few of the large
 * denominations as possible. Undefined when the float is too large to search.
 *
 * Such a float is never as much as one piece over: start with the whole till and take
 * pieces out until taking one more would go under.
 */
function nearestFloat(highestFirst: Stack[], target: Cents): Pieces | undefined {
  const counted = highestFirst.filter((stack) => stack.count > 0).reverse();
  const largest = counted[counted.length - 1]?.cents ?? 0;
  const limit = target + largest - 1;
  if (limit > SEARCH_LIMIT) return undefined;

  // reachable[i][sum]: can `sum` be made from the i smallest counted denominations?
  const nothing = new Uint8Array(limit + 1);
  nothing[0] = 1;
  const reachable = [nothing];
  // The fewest pieces of the denomination being added that reach each sum.
  const used = new Int32Array(limit + 1);
  for (const { cents, count } of counted) {
    const before = reachable[reachable.length - 1]!;
    const now = new Uint8Array(limit + 1);
    for (let sum = 0; sum <= limit; sum++) {
      if (before[sum]) {
        now[sum] = 1;
        used[sum] = 0;
      } else if (sum >= cents && now[sum - cents] && used[sum - cents]! < count) {
        now[sum] = 1;
        used[sum] = used[sum - cents]! + 1;
      }
    }
    reachable.push(now);
  }

  const withAll = reachable[reachable.length - 1]!;
  let rest = target;
  while (rest <= limit && !withAll[rest]) rest++;
  if (rest > limit) return undefined;

  // From the largest denomination down, keep the fewest that still leave a sum the smaller
  // ones can make.
  const float: Pieces = {};
  for (let i = counted.length - 1; i >= 0; i--) {
    const { key, cents } = counted[i]!;
    const withSmaller = reachable[i]!;
    let kept = 0;
    while (rest - kept * cents >= 0 && !withSmaller[rest - kept * cents]) kept++;
    if (rest - kept * cents < 0) return undefined;
    float[key] = kept;
    rest -= kept * cents;
  }
  return float;
}
