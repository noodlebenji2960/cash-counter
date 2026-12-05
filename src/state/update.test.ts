import { afterEach, describe, expect, it, vi } from "vitest";
import { reloadToLatest } from "./update";

type Listener = () => void;

/** A stand-in for the browser's service worker machinery, as far as the reload looks at it. */
function fakeServiceWorker(registration: object | undefined) {
  const listeners: Listener[] = [];
  const container = {
    getRegistration: vi.fn<() => Promise<object | undefined>>(() => Promise.resolve(registration)),
    addEventListener: vi.fn<(type: string, listener: Listener) => void>((_type, listener) => {
      listeners.push(listener);
    }),
    /** The waiting version has taken over. */
    takeOver: () => listeners.forEach((listener) => listener()),
  };
  vi.stubGlobal("navigator", { ...navigator, serviceWorker: container });
  return container;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("reloadToLatest", () => {
  it("lets a version that is waiting take over, and reloads once it has", async () => {
    const waiting = { postMessage: vi.fn<(message: unknown) => void>() };
    const container = fakeServiceWorker({
      update: () => Promise.resolve(),
      installing: null,
      waiting: waiting as unknown as ServiceWorker,
    });
    waiting.postMessage.mockImplementation(() => container.takeOver());
    const reload = vi.fn<() => void>();

    await reloadToLatest(reload);

    expect(waiting.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("waits for a version that is still downloading", async () => {
    const steps: string[] = [];
    const listeners: Listener[] = [];
    const installing = {
      state: "installing",
      addEventListener: (_type: string, listener: Listener) => listeners.push(listener),
    };
    const registration = {
      update: () => Promise.resolve(),
      installing: installing as unknown as ServiceWorker,
      waiting: null as ServiceWorker | null,
    };
    const container = fakeServiceWorker(registration);
    const reload = vi.fn<() => void>(() => {
      steps.push("reloaded");
    });

    const done = reloadToLatest(reload);
    await vi.waitFor(() => expect(listeners).toHaveLength(1));
    expect(reload).not.toHaveBeenCalled();

    // The download finishes: the new version is now waiting.
    installing.state = "installed";
    registration.waiting = {
      postMessage: () => {
        steps.push("told to take over");
        container.takeOver();
      },
    } as unknown as ServiceWorker;
    listeners.forEach((listener) => listener());
    await done;

    expect(steps).toEqual(["told to take over", "reloaded"]);
  });

  it("just reloads when there is nothing newer", async () => {
    fakeServiceWorker({ update: () => Promise.resolve(), installing: null, waiting: null });
    const reload = vi.fn<() => void>();
    await reloadToLatest(reload);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("just reloads when looking for a new version fails (no connection)", async () => {
    fakeServiceWorker({
      update: () => Promise.reject(new TypeError("offline")),
      installing: null,
      waiting: null,
    });
    const reload = vi.fn<() => void>();
    await reloadToLatest(reload);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("just reloads where there is no service worker at all", async () => {
    fakeServiceWorker(undefined);
    const reload = vi.fn<() => void>();
    await reloadToLatest(reload);
    expect(reload).toHaveBeenCalledTimes(1);

    vi.stubGlobal("navigator", { ...navigator, serviceWorker: undefined });
    await reloadToLatest(reload);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("does not wait for ever on a version that never takes over", async () => {
    vi.useFakeTimers();
    fakeServiceWorker({
      update: () => Promise.resolve(),
      installing: null,
      waiting: { postMessage: () => {} } as unknown as ServiceWorker,
    });
    const reload = vi.fn<() => void>();

    const done = reloadToLatest(reload);
    await vi.advanceTimersByTimeAsync(10_000);
    await done;
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
