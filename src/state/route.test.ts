import { describe, expect, it } from "vitest";
import { goBack, navigate, parseRoute, routeHash, type Route } from "./route";

describe("parseRoute and routeHash", () => {
  const routes: [string, Route][] = [
    ["#/tills", { view: "list", screen: "tills" }],
    ["#/safes", { view: "list", screen: "safes" }],
    ["#/tills/till-1", { view: "detail", screen: "tills", id: "till-1" }],
    ["#/safes/abc", { view: "detail", screen: "safes", id: "abc" }],
    ["#/history", { view: "history", series: "tills" }],
    ["#/history/safes", { view: "history", series: "safes" }],
    ["#/history/tills/till-1", { view: "history", series: "tills", id: "till-1" }],
    ["#/history/safes/safe-1", { view: "history", series: "safes", id: "safe-1" }],
  ];

  it.each(routes)("%s round-trips", (hash, route) => {
    expect(parseRoute(hash)).toEqual(route);
    expect(routeHash(route)).toBe(hash);
  });

  it("opens the tills for an empty or unknown address", () => {
    expect(parseRoute("")).toEqual({ view: "list", screen: "tills" });
    expect(parseRoute("#/nonsense")).toEqual({ view: "list", screen: "tills" });
  });

  it("keeps ids with unusual characters intact", () => {
    const route: Route = { view: "detail", screen: "tills", id: "a/b c%" };
    expect(parseRoute(routeHash(route))).toEqual(route);
  });

  it("falls back to the list for an address that was cut off or mistyped", () => {
    // "%" on its own is not valid in an address: decoding it throws
    expect(parseRoute("#/tills/50%")).toEqual({ view: "list", screen: "tills" });
    expect(parseRoute("#/safes/%E0%A4%A")).toEqual({ view: "list", screen: "safes" });
  });

  it("still opens the addresses the first version used", () => {
    expect(parseRoute("#/safe")).toEqual({ view: "list", screen: "safes" });
    expect(parseRoute("#/safe/safe-1")).toEqual({ view: "detail", screen: "safes", id: "safe-1" });
    expect(parseRoute("#/tills/till-1/history")).toEqual({
      view: "history",
      series: "tills",
      id: "till-1",
    });
    expect(parseRoute("#/safe/safe-1/history")).toEqual({
      view: "history",
      series: "safes",
      id: "safe-1",
    });
  });
});

describe("navigate and goBack", () => {
  it("moves to a screen", () => {
    navigate({ view: "detail", screen: "safes", id: "safe-1" });
    expect(window.location.hash).toBe("#/safes/safe-1");
  });

  it("replaces the address when there is no screen of ours to go back to", () => {
    window.history.replaceState(null, "", "#/tills/till-1");
    goBack({ view: "list", screen: "tills" });
    expect(window.location.hash).toBe("#/tills");
  });

  it("remembers how deep it is, so replacing a tab keeps the way back", () => {
    navigate({ view: "detail", screen: "tills", id: "till-1" });
    const depth = (window.history.state as { depth: number }).depth;
    navigate({ view: "list", screen: "safes" }, { replace: true });
    expect((window.history.state as { depth: number }).depth).toBe(depth);
    expect(window.location.hash).toBe("#/safes");
  });
});
