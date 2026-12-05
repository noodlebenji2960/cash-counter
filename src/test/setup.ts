/** Runs before every test file: a clean browser state, and the few browser features jsdom lacks. */

import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";
import i18n from "../i18n";
import { resetSaveFailures } from "../state/persistentStore";
import { reloadStores } from "../state/stores";

// jsdom has no layout, so nothing can be scrolled or measured.
window.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// jsdom's <dialog> cannot be opened as a modal.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
  this.dispatchEvent(new Event("close"));
};

beforeEach(async () => {
  localStorage.clear();
  reloadStores();
  resetSaveFailures();
  window.history.replaceState(null, "", "#/tills");
  await i18n.changeLanguage("en");
});

afterEach(() => {
  cleanup();
});
