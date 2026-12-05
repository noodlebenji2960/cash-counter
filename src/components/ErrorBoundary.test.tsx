import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initAnalytics, resetAnalytics } from "../analytics/analytics";
import { updateSettings } from "../state/actions";
import { ErrorBoundary } from "./ErrorBoundary";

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
