import { FileDown, FileUp, Trash2 } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "../domain/format";
import { useLocale } from "../i18n/useLocale";
import {
  deleteEverything,
  readBackup,
  restoreBackup,
  saveBackupFile,
  type BackupReading,
} from "../state/backup";
import { ConfirmDialog } from "./ConfirmDialog";

/**
 * The part of Settings about what this browser keeps: save it all to a file, load such a
 * file, or delete everything. A phone's browser may clear a site's data on its own, and an
 * app put on the home screen starts with none, so the file is how counts move and survive.
 */
export function DataSettings() {
  const { t } = useTranslation();
  const locale = useLocale();
  const picker = useRef<HTMLInputElement>(null);
  // The file just chosen: asked about if it is a backup, explained if it is not.
  const [chosen, setChosen] = useState<BackupReading | null>(null);
  const [restored, setRestored] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const field = event.target;
    const file = field.files?.[0];
    // Emptied, so that choosing the same file again is still a change.
    field.value = "";
    if (!file) return;
    setRestored(false);
    setChosen(readBackup(await file.text()));
  };

  const backup = chosen?.ok ? chosen : null;

  return (
    <section className="settings__section">
      <h3 className="settings__heading caps">{t("yourData")}</h3>
      <p className="settings__note">{t("dataNote")}</p>

      <div className="settings__actions">
        <button type="button" className="button" onClick={() => void saveBackupFile()}>
          <FileDown aria-hidden="true" />
          {t("saveBackup")}
        </button>
        <button type="button" className="button" onClick={() => picker.current?.click()}>
          <FileUp aria-hidden="true" />
          {t("restoreBackup")}
        </button>
      </div>
      <input
        ref={picker}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(event) => void readFile(event)}
      />

      {chosen && !chosen.ok && (
        <p className="settings__problem" role="alert">
          {t(chosen.reason === "newer" ? "backupNewer" : "backupUnreadable")}
        </p>
      )}
      {restored && <output className="settings__note">{t("backupRestored")}</output>}

      <button type="button" className="button button--danger" onClick={() => setDeleting(true)}>
        <Trash2 aria-hidden="true" />
        {t("deleteEverything")}
      </button>

      <ConfirmDialog
        open={backup !== null}
        title={t("restoreBackup")}
        message={
          backup?.savedAt === undefined
            ? t("restoreConfirm")
            : t("restoreConfirmDated", { date: formatDateTime(backup.savedAt, locale) })
        }
        confirmLabel={t("restore")}
        onCancel={() => setChosen(null)}
        onConfirm={() => {
          if (backup) restoreBackup(backup);
          setChosen(null);
          setRestored(true);
        }}
      />

      <ConfirmDialog
        open={deleting}
        title={t("deleteEverything")}
        message={t("deleteEverythingMessage")}
        confirmLabel={t("deleteEverything")}
        onCancel={() => setDeleting(false)}
        onConfirm={() => {
          deleteEverything();
          setDeleting(false);
          setRestored(false);
        }}
      />
    </section>
  );
}
