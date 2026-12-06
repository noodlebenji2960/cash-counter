import { ArrowDownToLine, ChartLine, Trash2, Weight } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Settings } from "../domain/types";
import { Dialog } from "./Dialog";
import { Switch } from "./Switch";

type Props = {
  open: boolean;
  /** Weight and auto scroll only apply to counting a till. */
  showTillOptions: boolean;
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onViewHistory: () => void;
  /** Whether anything is counted that could be cleared. */
  canClear: boolean;
  /** Asks what to clear: this one, or all of them. */
  onClear: () => void;
  onClose: () => void;
};

/** The "more options" sheet of a till or safe. */
export function OptionsDialog({
  open,
  showTillOptions,
  settings,
  onChange,
  onViewHistory,
  canClear,
  onClear,
  onClose,
}: Props) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} title={t("moreOptions")} onClose={onClose}>
      {showTillOptions && (
        <>
          <Switch
            label={t("showWeight")}
            icon={<Weight aria-hidden="true" />}
            checked={settings.showWeight}
            onChange={(showWeight) => onChange({ showWeight })}
          />
          <Switch
            label={t("enableAutoScroll")}
            icon={<ArrowDownToLine aria-hidden="true" />}
            checked={settings.autoScroll}
            onChange={(autoScroll) => onChange({ autoScroll })}
          />
        </>
      )}
      <button type="button" className="button button--block" onClick={onViewHistory}>
        <ChartLine aria-hidden="true" />
        {t("viewHistory")}
      </button>
      <button
        type="button"
        className="button button--block button--danger"
        disabled={!canClear}
        onClick={onClear}
      >
        <Trash2 aria-hidden="true" />
        {t("clearAll")}
      </button>
    </Dialog>
  );
}
