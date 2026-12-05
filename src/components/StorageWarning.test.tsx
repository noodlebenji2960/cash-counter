import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { setTillRow } from "../state/actions";
import { StorageWarning } from "./StorageWarning";

describe("StorageWarning", () => {
  it("stays out of the way while the browser is saving", () => {
    render(<StorageWarning />);
    setTillRow("till-1", "5000", { qty: 1 });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("speaks up when a count could not be saved, and offers a backup", () => {
    render(<StorageWarning />);
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    act(() => setTillRow("till-1", "5000", { qty: 1 }));

    expect(screen.getByRole("alert")).toHaveTextContent("Not being saved");
    expect(screen.getByRole("button", { name: "Save a backup" })).toBeInTheDocument();

    // Once the browser saves again, the warning goes.
    setItem.mockRestore();
    act(() => setTillRow("till-1", "5000", { qty: 2 }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
