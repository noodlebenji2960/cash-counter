import { Check, Download, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { consentStatus } from "../analytics/analytics";
import { fieldAmount, moneyOnly, parseCents } from "../domain/money";
import type { Item, ThemePreference } from "../domain/types";
import { SUPPORTED_LANGUAGES, languageName } from "../i18n";
import {
  addSafe,
  addTill,
  removeSafe,
  removeTill,
  renameSafe,
  renameTill,
  setFloat,
  updateSettings,
} from "../state/actions";
import { promptInstall, useInstallState } from "../state/install";
import { useStore } from "../state/persistentStore";
import { DEFAULT_FLOAT, cashupStore, configStore, settingsStore } from "../state/stores";
import { ACCENT_IDS, accentColour, type AccentId } from "../styles/accents";
import { ConfirmDialog } from "./ConfirmDialog";
import { DataSettings } from "./DataSettings";
import { Dialog } from "./Dialog";
import { NumberField } from "./NumberField";
import { PrivacyDialog } from "./PrivacyDialog";
import "./SettingsDialog.css";
import { Switch } from "./Switch";

type Kind = "till" | "safe";

const THEMES: { value: ThemePreference; label: "themeSystem" | "themeLight" | "themeDark" }[] = [
  { value: "system", label: "themeSystem" },
  { value: "light", label: "themeLight" },
  { value: "dark", label: "themeDark" },
];

/** The name of each accent colour, as the translations call it. */
const ACCENT_NAMES = {
  emerald: "accentEmerald",
  green: "accentGreen",
  teal: "accentTeal",
  cyan: "accentCyan",
  cobalt: "accentCobalt",
  indigo: "accentIndigo",
  violet: "accentViolet",
  pink: "accentPink",
  magenta: "accentMagenta",
  crimson: "accentCrimson",
  red: "accentRed",
  orange: "accentOrange",
  brown: "accentBrown",
  olive: "accentOlive",
  steel: "accentSteel",
  mauve: "accentMauve",
  taupe: "accentTaupe",
} as const satisfies Record<AccentId, string>;

type Props = {
  open: boolean;
  onClose: () => void;
};

/** Set up tills and safes, choose language and appearance, and look after the data. */
export function SettingsDialog({ open, onClose }: Props) {
  const { t } = useTranslation();
  const config = useStore(configStore);
  const settings = useStore(settingsStore);
  const { floats } = useStore(cashupStore);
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
          extraHeading={t("float")}
          // Each till's float, beside its name.
          renderExtra={(item) => (
            <NumberField
              className="settings__float"
              aria-label={t("floatOfShort", { name: item.name })}
              decimal
              value={fieldAmount(floats[item.id] ?? DEFAULT_FLOAT)}
              sanitize={moneyOnly}
              onValueChange={(text) => setFloat(item.id, parseCents(text))}
              maxLength={8}
              enterKeyHint="done"
            />
          )}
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
          <h3 className="settings__heading caps" id="settings-language">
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
          <legend className="settings__heading caps">{t("appearance")}</legend>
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

        <fieldset className="settings__section settings__accents">
          <legend className="settings__heading caps">{t("accentColour")}</legend>
          {ACCENT_IDS.map((accent) => (
            <label
              key={accent}
              className="settings__accent pressable"
              style={{ "--swatch": accentColour(accent) } as CSSProperties}
            >
              <input
                type="radio"
                name="accent"
                className="visually-hidden"
                checked={settings.accent === accent}
                onChange={() => updateSettings({ accent })}
              />
              <span className="settings__swatch">
                <Check aria-hidden="true" />
              </span>
              <span className="visually-hidden">{t(ACCENT_NAMES[accent])}</span>
            </label>
          ))}
        </fieldset>

        {/* Offered where it can be done: a button where the browser has an install prompt,
            the manual steps on iPhone and iPad, nothing once it is installed. */}
        {(install === "prompt" || install === "ios") && (
          <section className="settings__section">
            <h3 className="settings__heading caps">{t("install")}</h3>
            <p className="settings__note">{t("installBenefit")}</p>
            {install === "prompt" ? (
              <button type="button" className="button" onClick={() => void promptInstall()}>
                <Download aria-hidden="true" />
                {t("installApp")}
              </button>
            ) : (
              <>
                <p>{t("installIosHint")}</p>
                <p className="settings__note">{t("installIosData")}</p>
              </>
            )}
          </section>
        )}

        <DataSettings />

        <section className="settings__section">
          <h3 className="settings__heading caps">{t("privacy")}</h3>
          {consent !== "unavailable" && (
            <Switch
              label={t("analyticsSetting")}
              checked={consent === "granted"}
              onChange={(analytics) => updateSettings({ analytics })}
            />
          )}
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
  /** Something more to set for each one, beside its name (a till's float). */
  renderExtra?: (item: Item) => ReactNode;
  extraHeading?: string;
};

/** The list of tills (or safes) with add, rename and remove. */
function ItemsSection({
  title,
  addLabel,
  items,
  onAdd,
  onRename,
  onRemove,
  renderExtra,
  extraHeading,
}: ItemsSectionProps) {
  const { t } = useTranslation();
  // The name before editing started: Escape, or an emptied field, puts it back.
  const [editing, setEditing] = useState<{ id: string; before: string } | null>(null);

  // When editing ends, focus goes back to the pencil it started from.
  const pencils = useRef(new Map<string, HTMLButtonElement>());
  const focusPencil = useRef<string | null>(null);
  useEffect(() => {
    if (editing || focusPencil.current === null) return;
    pencils.current.get(focusPencil.current)?.focus();
    focusPencil.current = null;
  });

  const finish = (how: { keep: boolean; refocus: boolean }) => {
    if (!editing) return;
    const item = items.find((candidate) => candidate.id === editing.id);
    if (item && (!how.keep || item.name.trim() === "")) onRename(item.id, editing.before);
    if (how.refocus) focusPencil.current = editing.id;
    setEditing(null);
  };

  return (
    <section className="settings__section">
      <div className="settings__items-head">
        <h3 className="settings__heading caps">{title}</h3>
        {extraHeading && (
          <span className="settings__heading caps" aria-hidden="true">
            {extraHeading}
          </span>
        )}
      </div>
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
                  enterKeyHint="done"
                  // The user just pressed the pencil on this row: typing goes here next.
                  // oxlint-disable-next-line jsx-a11y/no-autofocus
                  autoFocus
                  onChange={(event) => onRename(item.id, event.target.value)}
                  // Leaving the field in any way keeps the name. Focus follows the user if
                  // they went to another control, and returns to the pencil otherwise.
                  onBlur={(event) => {
                    const next = event.relatedTarget;
                    finish({
                      keep: true,
                      refocus: !(next instanceof HTMLElement) || next.dataset.role === "save",
                    });
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      // Used up here: focus is about to move to the pencil, and the rest of
                      // this key press must not land there and press it.
                      event.preventDefault();
                      finish({ keep: true, refocus: true });
                    }
                    if (event.key === "Escape") {
                      // Escape gives up the rename; it must not close the whole sheet too.
                      event.preventDefault();
                      event.stopPropagation();
                      finish({ keep: false, refocus: true });
                    }
                  }}
                />
              ) : (
                <span className="settings__name">{item.name}</span>
              )}
              {renderExtra?.(item)}
              {/* Two buttons with keys of their own, so that one never turns into the other
                  under a finger: pressing the tick blurs the field first, and a click that
                  then landed on a recycled button would start the rename all over again. */}
              {isEditing ? (
                <button
                  key="save"
                  type="button"
                  className="icon-button"
                  aria-label={t("save")}
                  data-role="save"
                  onClick={() => finish({ keep: true, refocus: true })}
                >
                  <Check aria-hidden="true" />
                </button>
              ) : (
                <button
                  key="rename"
                  type="button"
                  className="icon-button"
                  aria-label={t("renameItem", { name: item.name })}
                  ref={(button) => {
                    if (button) pencils.current.set(item.id, button);
                    else pencils.current.delete(item.id);
                  }}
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
