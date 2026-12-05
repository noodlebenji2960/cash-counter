import { useState } from "react";
import { useTranslation } from "react-i18next";
import { consentStatus } from "../analytics/analytics";
import { updateSettings } from "../state/actions";
import { useStore } from "../state/persistentStore";
import { settingsStore } from "../state/stores";
import { PrivacyDialog } from "./PrivacyDialog";

/**
 * Asks once whether usage statistics are allowed. Nothing is sent until the answer is yes.
 * Both answers are the same kind of button: refusing is as easy as allowing.
 */
export function ConsentBanner() {
  const { t } = useTranslation();
  const settings = useStore(settingsStore);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  if (consentStatus(settings.analytics) !== "undecided") return null;
  return (
    <section className="notice" aria-label={t("analyticsTitle")}>
      <p className="notice__text">
        <strong>{t("analyticsTitle")}</strong>
        {t("analyticsAsk")}{" "}
        <button type="button" className="notice__link" onClick={() => setPrivacyOpen(true)}>
          {t("privacyDetails")}
        </button>
      </p>
      <div className="notice__actions">
        <button
          type="button"
          className="button"
          onClick={() => updateSettings({ analytics: false })}
        >
          {t("analyticsDecline")}
        </button>
        <button
          type="button"
          className="button"
          onClick={() => updateSettings({ analytics: true })}
        >
          {t("analyticsAllow")}
        </button>
      </div>
      <PrivacyDialog open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </section>
  );
}
