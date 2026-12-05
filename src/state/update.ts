/**
 * Reloading onto the newest version of the app.
 *
 * A plain reload of an installed app shows the copy the service worker already holds. When
 * that copy is the one that just crashed, this is the way out: look for a newer one, wait
 * for it to be ready, let it take over, and only then reload. Every step has a time limit,
 * so being offline costs a few seconds and nothing more.
 */

const wait = (ms: number): Promise<undefined> =>
  new Promise((resolve) => window.setTimeout(() => resolve(undefined), ms));

const within = <T>(promise: Promise<T>, ms: number): Promise<T | undefined> =>
  Promise.race([promise, wait(ms)]);

/** Resolves once a version that is being downloaded has finished. */
const installed = (worker: ServiceWorker): Promise<void> =>
  new Promise((resolve) => {
    const check = () => {
      if (worker.state !== "installing") resolve();
    };
    worker.addEventListener("statechange", check);
    check();
  });

export async function reloadToLatest(
  reload: () => void = () => window.location.reload(),
): Promise<void> {
  try {
    const registration = await within(navigator.serviceWorker.getRegistration(), 2000);
    if (registration) {
      await within(
        registration.update().catch(() => undefined),
        4000,
      );
      if (registration.installing) await within(installed(registration.installing), 10_000);

      const waiting = registration.waiting;
      if (waiting) {
        const tookOver = new Promise<void>((resolve) => {
          navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), {
            once: true,
          });
        });
        // The message the generated service worker listens for (vite-plugin-pwa, "prompt").
        waiting.postMessage({ type: "SKIP_WAITING" });
        await within(tookOver, 3000);
      }
    }
  } catch {
    // No service worker here (a plain http page, some private windows): just reload.
  }
  reload();
}
