import { useTranslation } from "react-i18next";
import { useRegisterSW } from "virtual:pwa-register/react";

const HOUR = 60 * 60 * 1000;

/**
 * Registers the service worker (offline use) and, when a new version has been downloaded,
 * offers to switch to it. Never reloads on its own: that could interrupt a count.
 */
export function UpdatePrompt() {
  const { t } = useTranslation();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      // Failing (no connection) is fine; the next look tries again.
      const look = () => void registration.update().catch(() => {});
      // An installed app can stay open for days: look for a new version every hour, and
      // whenever it comes back to the front, because phones stop timers in the background.
      setInterval(look, HOUR);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") look();
      });
    },
  });

  if (!needRefresh) return null;
  return (
    <output className="notice">
      <span className="notice__text">{t("updateAvailable")}</span>
      <span className="notice__actions">
        <button type="button" className="button" onClick={() => setNeedRefresh(false)}>
          {t("dismiss")}
        </button>
        <button
          type="button"
          className="button button--primary"
          onClick={() => void updateServiceWorker()}
        >
          {t("reload")}
        </button>
      </span>
    </output>
  );
}
