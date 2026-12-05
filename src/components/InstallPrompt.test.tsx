import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { watchInstall } from "../state/install";
import { settingsStore } from "../state/stores";
import { ASK_AGAIN_AFTER, InstallPrompt } from "./InstallPrompt";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1";

/** What Chrome hands the page when the app can be installed. */
function offerInstall() {
  const prompt = vi.fn<() => Promise<void>>(() => Promise.resolve());
  const event = Object.assign(new Event("beforeinstallprompt"), { prompt });
  act(() => {
    window.dispatchEvent(event);
  });
  return prompt;
}

const question = () =>
  screen.queryByRole("region", { name: "Put Cash Counter on your home screen" });

beforeEach(() => {
  watchInstall();
  // The statistics question has been answered: nothing else is on screen.
  settingsStore.set((settings) => ({ ...settings, analytics: false }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("InstallPrompt", () => {
  it("says nothing where the app cannot be installed", () => {
    render(<InstallPrompt />);
    expect(question()).not.toBeInTheDocument();
  });

  it("offers the browser's own install where there is one", async () => {
    render(<InstallPrompt />);
    const prompt = offerInstall();
    expect(question()).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole("button", { name: "Install app" }));
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(question()).not.toBeInTheDocument();
  });

  it("explains the steps on an iPhone", () => {
    vi.stubGlobal("navigator", { ...navigator, userAgent: IPHONE, maxTouchPoints: 5 });
    render(<InstallPrompt />);
    expect(question()).toHaveTextContent("tap the Share button");
    expect(screen.queryByRole("button", { name: "Install app" })).not.toBeInTheDocument();
  });

  it("goes away for a month when put off, then asks again", async () => {
    vi.stubGlobal("navigator", { ...navigator, userAgent: IPHONE, maxTouchPoints: 5 });
    const { unmount } = render(<InstallPrompt />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Not now" }));
    expect(question()).not.toBeInTheDocument();
    unmount();

    // A visit a little under a month later: still nothing.
    const putOffAt = settingsStore.get().installPutOffAt!;
    vi.useFakeTimers({ now: putOffAt + ASK_AGAIN_AFTER - 1000 });
    const early = render(<InstallPrompt />);
    expect(question()).not.toBeInTheDocument();
    early.unmount();

    // A visit after a month: asked again.
    vi.setSystemTime(putOffAt + ASK_AGAIN_AFTER + 1000);
    render(<InstallPrompt />);
    expect(question()).toBeInTheDocument();
  });

  it("waits while the statistics question is open", () => {
    vi.stubEnv("VITE_GA_MEASUREMENT_ID", "G-TEST123");
    settingsStore.set((settings) => ({ ...settings, analytics: null }));
    vi.stubGlobal("navigator", { ...navigator, userAgent: IPHONE, maxTouchPoints: 5 });
    render(<InstallPrompt />);
    expect(question()).not.toBeInTheDocument();
    vi.unstubAllEnvs();
  });

  it("is not offered once the app runs from the home screen", () => {
    vi.stubGlobal("navigator", {
      ...navigator,
      userAgent: IPHONE,
      maxTouchPoints: 5,
      standalone: true,
    });
    render(<InstallPrompt />);
    expect(question()).not.toBeInTheDocument();
  });
});
