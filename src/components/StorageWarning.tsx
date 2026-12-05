import { useTranslation } from "react-i18next";
import { saveBackupFile } from "../state/backup";
import { useSaveFailed } from "../state/persistentStore";

/**
 * Shown while the browser refuses to save (its storage is full, or blocked as in some
 * private windows): better to hear it now than to find the count gone tomorrow. The backup
 * still works, because it is made from what the page holds in memory.
 */
export function StorageWarning() {
  const { t } = useTranslation();
  if (!useSaveFailed()) return null;
  return (
    <div className="notice notice--danger" role="alert">
      <p className="notice__text">
        <strong>{t("notSavedTitle")}</strong>
        {t("notSavedText")}
      </p>
      <div className="notice__actions">
        <button type="button" className="button" onClick={() => void saveBackupFile()}>
          {t("saveBackup")}
        </button>
      </div>
    </div>
  );
}
