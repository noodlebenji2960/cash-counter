import { useTranslation } from "react-i18next";
import { measurementId } from "../analytics/analytics";
import { Dialog } from "./Dialog";
import "./PrivacyDialog.css";

const GOOGLE_DATA_USE = "https://policies.google.com/technologies/partner-sites";

type Props = {
  open: boolean;
  onClose: () => void;
};

/** What the app stores, what it may send if allowed, and how to change that. */
export function PrivacyDialog({ open, onClose }: Props) {
  const { t } = useTranslation();
  const hasAnalytics = measurementId() !== undefined;
  const repository = import.meta.env.VITE_REPOSITORY_URL;

  return (
    <Dialog open={open} title={t("privacy")} onClose={onClose}>
      <section className="privacy__section">
        <h3>{t("privacyCountsTitle")}</h3>
        <p>{t("privacyCountsText")}</p>
      </section>

      {hasAnalytics ? (
        <section className="privacy__section">
          <h3>{t("privacyStatsTitle")}</h3>
          <p>{t("privacyStatsText")}</p>
          <p>{t("privacyChoiceText")}</p>
        </section>
      ) : (
        <p>{t("privacyNoStats")}</p>
      )}

      <ul className="privacy__links">
        {hasAnalytics && (
          <li>
            <a className="text-link" href={GOOGLE_DATA_USE} target="_blank" rel="noreferrer">
              {t("privacyGoogleLink")}
            </a>
          </li>
        )}
        {repository && (
          <li>
            <a className="text-link" href={repository} target="_blank" rel="noreferrer">
              {t("privacyProjectLink")}
            </a>
          </li>
        )}
      </ul>
    </Dialog>
  );
}
