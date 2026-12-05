import { useState } from "react";
import { useTranslation } from "react-i18next";
import { consentStatus } from "../analytics/analytics";
import { updateSettings } from "../state/actions";
import { promptInstall, useInstallState } from "../state/install";
import { useStore } from "../state/persistentStore";
import { settingsStore } from "../state/stores";

/** Put off, the offer comes back after this long: once a month at most. */
export const ASK_AGAIN_AFTER = 30 * 24 * 60 * 60 * 1000;

/**
 * Offers to put the app on the home screen, wherever that can be done and it has not been
 * done yet: with the browser's own install prompt (Android, desktop), or with the steps to
 * follow (iPhone and iPad, where only Safari's Share menu can do it). Installed, the app
 * opens like any other and the phone stops clearing its data on its own.
 *
 * It waits while the statistics question is open, so the two never stack, and "Not now"
 * keeps it away for a month.
 */
export function InstallPrompt() {
  const { t } = useTranslation();
  const install = useInstallState();
  const settings = useStore(settingsStore);
  // When the page opened: a month is counted from one visit to the next.
  const [now] = useState(Date.now);

  if (install !== "prompt" && install !== "ios") return null;
  if (consentStatus(settings.analytics) === "undecided") return null;
  const putOffAt = settings.installPutOffAt;
  if (putOffAt !== null && putOffAt >= now - ASK_AGAIN_AFTER) return null;

  const putOff = () => updateSettings({ installPutOffAt: Date.now() });

  return (
    <section className="notice" aria-label={t("installTitle")}>
      <p className="notice__text">
        <strong>{t("installTitle")}</strong>
        {t("installBenefit")}
        {install === "ios" && <> {t("installIosHint")}</>}
      </p>
      <div className="notice__actions">
        <button type="button" className="button" onClick={putOff}>
          {t("dismiss")}
        </button>
        {install === "prompt" && (
          <button
            type="button"
            className="button button--primary"
            onClick={() => {
              // Whatever the answer to the browser's own question, this one is done for now.
              putOff();
              void promptInstall();
            }}
          >
            {t("installApp")}
          </button>
        )}
      </div>
    </section>
  );
}
