import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { settingsStore } from "../state/stores";
import { ConsentBanner } from "./ConsentBanner";

afterEach(() => vi.unstubAllEnvs());

const withAnalytics = () => vi.stubEnv("VITE_GA_MEASUREMENT_ID", "G-TEST123");

describe("ConsentBanner", () => {
  it("does not appear in a build without analytics", () => {
    vi.stubEnv("VITE_GA_MEASUREMENT_ID", "");
    const { container } = render(<ConsentBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  it("asks once, with refusing as easy as allowing", () => {
    withAnalytics();
    render(<ConsentBanner />);
    const banner = screen.getByRole("region", { name: "Usage statistics" });
    const decline = within(banner).getByRole("button", { name: "No thanks" });
    const allow = within(banner).getByRole("button", { name: "Allow" });
    expect(decline.className).toBe(allow.className);
  });

  it("remembers a no and goes away", async () => {
    withAnalytics();
    render(<ConsentBanner />);
    await userEvent.setup().click(screen.getByRole("button", { name: "No thanks" }));
    expect(settingsStore.get().analytics).toBe(false);
    expect(screen.queryByRole("region", { name: "Usage statistics" })).not.toBeInTheDocument();
  });

  it("remembers a yes and goes away", async () => {
    withAnalytics();
    render(<ConsentBanner />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Allow" }));
    expect(settingsStore.get().analytics).toBe(true);
    expect(screen.queryByRole("region", { name: "Usage statistics" })).not.toBeInTheDocument();
  });

  it("explains itself on request", async () => {
    withAnalytics();
    render(<ConsentBanner />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Privacy details" }));
    const dialog = screen.getByRole("dialog", { name: "Privacy" });
    // A sheet of its own, not a part of the notice: it must not take on the notice's layout.
    expect(screen.getByRole("region", { name: "Usage statistics" })).not.toContainElement(dialog);
    expect(dialog).toHaveTextContent("Your counts stay with you");
    expect(dialog).toHaveTextContent("Usage statistics are optional");
    expect(within(dialog).getByRole("link", { name: "How Google uses this data" })).toHaveAttribute(
      "href",
      expect.stringContaining("policies.google.com"),
    );
  });
});

describe("the choice in Settings", () => {
  async function openSettings() {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Settings" }));
    return user;
  }

  it("can be changed at any time", async () => {
    withAnalytics();
    const user = await openSettings();
    const toggle = screen.getByRole("switch", { name: "Share usage statistics" });
    expect(toggle).not.toBeChecked();

    await user.click(toggle);
    expect(settingsStore.get().analytics).toBe(true);
    await user.click(toggle);
    expect(settingsStore.get().analytics).toBe(false);
  });

  it("is not offered in a build without analytics, but privacy is still explained", async () => {
    vi.stubEnv("VITE_GA_MEASUREMENT_ID", "");
    const user = await openSettings();
    expect(
      screen.queryByRole("switch", { name: "Share usage statistics" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Privacy details" }));
    expect(screen.getByRole("dialog", { name: "Privacy" })).toHaveTextContent(
      "This copy of the app collects no statistics at all.",
    );
  });
});
