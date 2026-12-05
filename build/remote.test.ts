import { describe, expect, it } from "vitest";
import { webAddress } from "./remote.ts";

describe("webAddress", () => {
  it("turns the usual remotes into the address of the project's page", () => {
    expect(webAddress("git@github.com:someone/cash-counter.git")).toBe(
      "https://github.com/someone/cash-counter",
    );
    expect(webAddress("https://github.com/someone/cash-counter.git\n")).toBe(
      "https://github.com/someone/cash-counter",
    );
    expect(webAddress("https://github.com/someone/cash-counter")).toBe(
      "https://github.com/someone/cash-counter",
    );
    expect(webAddress("ssh://git@github.com:22/someone/cash-counter.git")).toBe(
      "https://github.com/someone/cash-counter",
    );
  });

  it("never lets a name or a token kept in the remote into the app", () => {
    const address = webAddress("https://someone:ghp_secret123@github.com/someone/cash-counter.git");
    expect(address).toBe("https://github.com/someone/cash-counter");
    expect(webAddress("https://token-only@github.com/someone/cash-counter.git")).not.toContain(
      "token-only",
    );
  });

  it("gives nothing for a remote that is not a web address", () => {
    expect(webAddress("")).toBe("");
    expect(webAddress("/srv/git/cash-counter.git")).toBe("");
    expect(webAddress("../cash-counter")).toBe("");
    expect(webAddress("backupserver:repos/cash-counter")).toBe("");
    expect(webAddress("file:///srv/git/cash-counter.git")).toBe("");
  });
});
