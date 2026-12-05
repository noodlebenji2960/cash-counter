import { describe, expect, it } from "vitest";
import { goBack, navigate, parseRoute, routeHash, type Route } from "./route";

describe("parseRoute and routeHash", () => {
  const routes: [string, Route][] = [
    ["#/tills", { screen: "tills", view: "list" }],
    ["#/safe", { screen: "safe", view: "list" }],
    ["#/tills/till-1", { screen: "tills", view: "detail", id: "till-1" }],
    ["#/safe/abc/history", { screen: "safe", view: "history", id: "abc" }],
  ];

  it.each(routes)("%s round-trips", (hash, route) => {
    expect(parseRoute(hash)).toEqual(route);
    expect(routeHash(route)).toBe(hash);
  });

  it("opens the tills for an empty or unknown address", () => {
    expect(parseRoute("")).toEqual({ screen: "tills", view: "list" });
    expect(parseRoute("#/nonsense")).toEqual({ screen: "tills", view: "list" });
  });

  it("keeps ids with unusual characters intact", () => {
    const route: Route = { screen: "tills", view: "detail", id: "a/b c" };
    expect(parseRoute(routeHash(route))).toEqual(route);
  });
});

describe("navigate and goBack", () => {
  it("moves to a screen", () => {
    navigate({ screen: "safe", view: "detail", id: "safe-1" });
    expect(window.location.hash).toBe("#/safe/safe-1");
  });

  it("replaces the address when there is no screen of ours to go back to", () => {
    window.history.replaceState(null, "", "#/tills/till-1");
    goBack({ screen: "tills", view: "list" });
    expect(window.location.hash).toBe("#/tills");
  });

  it("remembers how deep it is, so replacing a tab keeps the way back", () => {
    navigate({ screen: "tills", view: "detail", id: "till-1" });
    const depth = (window.history.state as { depth: number }).depth;
    navigate({ screen: "safe", view: "list" }, { replace: true });
    expect((window.history.state as { depth: number }).depth).toBe(depth);
    expect(window.location.hash).toBe("#/safe");
  });
});
