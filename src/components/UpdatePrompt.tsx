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
      // An installed app can stay open for days: look for a new version every hour.
      // Failing (no connection) is fine; the next hour tries again.
      if (registration) setInterval(() => void registration.update().catch(() => {}), HOUR);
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
