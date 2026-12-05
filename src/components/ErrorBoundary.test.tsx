import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initAnalytics, resetAnalytics } from "../analytics/analytics";
import { updateSettings } from "../state/actions";
import { reloadToLatest } from "../state/update";
import { ErrorBoundary } from "./ErrorBoundary";

vi.mock("../state/update", () => ({
  reloadToLatest: vi.fn<() => Promise<void>>(() => Promise.resolve()),
}));

function Broken(): never {
  throw new TypeError("could not read Maria's till");
}

describe("ErrorBoundary", () => {
  beforeEach(() => {
    // React prints every caught error; keep the test output readable.
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("shows a message and a way to reload instead of a blank page", () => {
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
  });

  it("reloads onto the newest version, staying on the screen that broke", async () => {
    window.history.replaceState(null, "", "#/tills/till-2");
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Reload" }));

    expect(reloadToLatest).toHaveBeenCalledTimes(1);
    expect(window.location.hash).toBe("#/tills/till-2");
    // One press is enough: both ways out are switched off while it works.
    expect(screen.getByRole("button", { name: "Reload" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Go to the first screen" })).toBeDisabled();
  });

  it("can go back to the first screen, in case this one cannot be shown at all", async () => {
    window.history.replaceState(null, "", "#/tills/till-2");
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Go to the first screen" }));

    expect(window.location.hash).toBe("#/tills");
    expect(reloadToLatest).toHaveBeenCalled();
  });

  it("can stay silent instead, for a part the app works without", () => {
    render(
      <ErrorBoundary fallback={null}>
        <Broken />
      </ErrorBoundary>,
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("reports only the kind of error, never its message", () => {
    resetAnalytics();
    vi.stubEnv("VITE_GA_MEASUREMENT_ID", "G-TEST123");
    updateSettings({ analytics: true });
    initAnalytics();

    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    );

    const sent = JSON.stringify(
      (window.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>)),
    );
    expect(sent).toContain('"exception"');
    expect(sent).toContain("TypeError");
    expect(sent).not.toContain("Maria");
  });
});
