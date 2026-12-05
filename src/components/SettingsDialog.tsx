import { Check, Download, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { consentStatus } from "../analytics/analytics";
import type { ThemePreference } from "../domain/types";
import { SUPPORTED_LANGUAGES, languageName } from "../i18n";
import {
  addSafe,
  addTill,
  removeSafe,
  removeTill,
  renameSafe,
  renameTill,
  updateSettings,
} from "../state/actions";
import { promptInstall, useInstallState } from "../state/install";
import { useStore } from "../state/persistentStore";
import { configStore, settingsStore } from "../state/stores";
import { ConfirmDialog } from "./ConfirmDialog";
import { Dialog } from "./Dialog";
import { PrivacyDialog } from "./PrivacyDialog";
import "./SettingsDialog.css";
import { Switch } from "./Switch";

type Item = { id: string; name: string };
type Kind = "till" | "safe";

const THEMES: { value: ThemePreference; label: "themeSystem" | "themeLight" | "themeDark" }[] = [
  { value: "system", label: "themeSystem" },
  { value: "light", label: "themeLight" },
  { value: "dark", label: "themeDark" },
];

type Props = {
  open: boolean;
  onClose: () => void;
};

/** Set up tills and safes, and choose language and appearance. */
export function SettingsDialog({ open, onClose }: Props) {
  const { t } = useTranslation();
  const config = useStore(configStore);
  const settings = useStore(settingsStore);
  const [removing, setRemoving] = useState<{ kind: Kind; item: Item } | null>(null);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const consent = consentStatus(settings.analytics);
  const install = useInstallState();

  return (
    <>
      <Dialog
        open={open}
        title={t("settings")}
        onClose={onClose}
        footer={
          <button type="button" className="button button--primary" onClick={onClose}>
            {t("done")}
          </button>
        }
      >
        <ItemsSection
          title={t("tills")}
          addLabel={t("addTill")}
          items={config.tills}
          onAdd={addTill}
          onRename={renameTill}
          onRemove={(item) => setRemoving({ kind: "till", item })}
        />
        <ItemsSection
          title={t("safes")}
          addLabel={t("addSafe")}
          items={config.safes}
          onAdd={addSafe}
          onRename={renameSafe}
          onRemove={(item) => setRemoving({ kind: "safe", item })}
        />

        <section className="settings__section">
          <h3 className="settings__heading" id="settings-language">
            {t("language")}
          </h3>
          <select
            className="input"
            aria-labelledby="settings-language"
            value={settings.language ?? ""}
            onChange={(event) => updateSettings({ language: event.target.value || null })}
          >
            <option value="">{t("languageAuto")}</option>
            {SUPPORTED_LANGUAGES.map((code) => (
              <option key={code} value={code}>
                {languageName(code)}
              </option>
            ))}
          </select>
        </section>

        <fieldset className="settings__section settings__themes">
          <legend className="settings__heading">{t("appearance")}</legend>
          {THEMES.map(({ value, label }) => (
            <label key={value} className="settings__theme pressable">
              <input
                type="radio"
                name="theme"
                className="visually-hidden"
                checked={settings.theme === value}
                onChange={() => updateSettings({ theme: value })}
              />
              <span>{t(label)}</span>
            </label>
          ))}
        </fieldset>

        {/* Offered where it can be done: a button where the browser has an install prompt,
            the manual steps on iPhone and iPad, nothing once it is installed. */}
        {(install === "prompt" || install === "ios") && (
          <section className="settings__section">
            <h3 className="settings__heading">{t("install")}</h3>
            <p className="settings__note">{t("installBenefit")}</p>
            {install === "prompt" ? (
              <button type="button" className="button" onClick={() => void promptInstall()}>
                <Download aria-hidden="true" />
                {t("installApp")}
              </button>
            ) : (
              <p>{t("installIosHint")}</p>
            )}
          </section>
        )}

        <section className="settings__section">
          <h3 className="settings__heading">{t("privacy")}</h3>
          {consent !== "unavailable" && (
            <Switch
              label={t("analyticsSetting")}
              checked={consent === "granted"}
              onChange={(analytics) => updateSettings({ analytics })}
            />
          )}
          <p className="settings__note">{t("dataNote")}</p>
          <button type="button" className="button" onClick={() => setPrivacyOpen(true)}>
            {t("privacyDetails")}
          </button>
        </section>

        <p className="settings__note">
          {t("version", { version: import.meta.env.VITE_APP_VERSION })}
        </p>
      </Dialog>

      <PrivacyDialog open={privacyOpen} onClose={() => setPrivacyOpen(false)} />

      <ConfirmDialog
        open={removing !== null}
        title={t("removeItemTitle", { name: removing?.item.name ?? "" })}
        message={t("removeItemMessage")}
        confirmLabel={t("remove")}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing?.kind === "till") removeTill(removing.item.id);
          if (removing?.kind === "safe") removeSafe(removing.item.id);
          setRemoving(null);
        }}
      />
    </>
  );
}

type ItemsSectionProps = {
  title: string;
  addLabel: string;
  items: Item[];
  onAdd: () => void;
  onRename: (id: string, name: string) => void;
  onRemove: (item: Item) => void;
};

/** The list of tills (or safes) with add, rename and remove. */
function ItemsSection({ title, addLabel, items, onAdd, onRename, onRemove }: ItemsSectionProps) {
  const { t } = useTranslation();
  // The name before editing started, so an emptied field can be put back.
  const [editing, setEditing] = useState<{ id: string; before: string } | null>(null);

  const finishEditing = () => {
    if (!editing) return;
    const item = items.find((candidate) => candidate.id === editing.id);
    if (item && item.name.trim() === "") onRename(item.id, editing.before);
    setEditing(null);
  };

  return (
    <section className="settings__section">
      <h3 className="settings__heading">{title}</h3>
      <ul className="settings__items">
        {items.map((item) => {
          const isEditing = editing?.id === item.id;
          return (
            <li key={item.id} className="settings__item">
              {isEditing ? (
                <input
                  className="input"
                  aria-label={t("itemName", { name: editing.before })}
                  value={item.name}
                  maxLength={40}
                  // The user just pressed the pencil on this row: typing goes here next.
                  // oxlint-disable-next-line jsx-a11y/no-autofocus
                  autoFocus
                  onChange={(event) => onRename(item.id, event.target.value)}
                  onBlur={finishEditing}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") finishEditing();
                  }}
                />
              ) : (
                <span className="settings__name">{item.name}</span>
              )}
              {isEditing ? (
                <button
                  type="button"
                  className="icon-button"
                  aria-label={t("save")}
                  onClick={finishEditing}
                >
                  <Check aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  className="icon-button"
                  aria-label={t("renameItem", { name: item.name })}
                  onClick={() => setEditing({ id: item.id, before: item.name })}
                >
                  <Pencil aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                className="icon-button"
                aria-label={t("removeItem", { name: item.name })}
                // The app always keeps one till and one safe.
                disabled={items.length <= 1}
                onClick={() => onRemove(item)}
              >
                <Trash2 aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="button button--block" onClick={onAdd}>
        <Plus aria-hidden="true" />
        {addLabel}
      </button>
    </section>
  );
}
