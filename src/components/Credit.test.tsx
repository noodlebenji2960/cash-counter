import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { Credit } from "./Credit";

afterEach(() => vi.unstubAllEnvs());

describe("Credit", () => {
  it("names the author and links to their GitHub profile", () => {
    vi.stubEnv("VITE_AUTHOR_NAME", "Ada Lovelace");
    vi.stubEnv("VITE_AUTHOR_URL", "https://github.com/ada");
    render(<Credit />);

    expect(screen.getByRole("contentinfo")).toHaveTextContent("Made by Ada Lovelace");
    const link = screen.getByRole("link", { name: "Ada Lovelace" });
    expect(link).toHaveAttribute("href", "https://github.com/ada");
    expect(link).toHaveAttribute("rel", "noreferrer");
  });

  it("is the footer of the lists and the history", () => {
    vi.stubEnv("VITE_AUTHOR_NAME", "Ada Lovelace");
    vi.stubEnv("VITE_AUTHOR_URL", "https://github.com/ada");
    for (const address of ["#/tills", "#/safes", "#/history", "#/history/tills/till-1"]) {
      window.history.replaceState(null, "", address);
      const { unmount } = render(<App />);
      expect(screen.getByRole("contentinfo"), address).toHaveTextContent("Made by Ada Lovelace");
      unmount();
    }
  });

  it("gives way on a count's screen to the total and buttons at its foot", () => {
    vi.stubEnv("VITE_AUTHOR_NAME", "Ada Lovelace");
    vi.stubEnv("VITE_AUTHOR_URL", "https://github.com/ada");
    window.history.replaceState(null, "", "#/tills/till-1");
    render(<App />);
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
  });

  it("shows nothing in a build that knows no author", () => {
    vi.stubEnv("VITE_AUTHOR_NAME", "");
    vi.stubEnv("VITE_AUTHOR_URL", "");
    const { container } = render(<Credit />);
    expect(container).toBeEmptyDOMElement();
  });
});
