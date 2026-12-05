import { EllipsisVertical, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "../domain/format";
import type { ScreenType } from "../domain/types";
import {
  clearSafe,
  clearTill,
  createDefaultInputs,
  setFloatAmount,
  setSafeInput,
  setSafeOthers,
  setTillInput,
  updateSettings,
} from "../state/actions";
import { useStore } from "../state/persistentStore";
import { goBack, navigate } from "../state/route";
import { cashupStore, configStore, settingsStore } from "../state/stores";
import { ConfirmDialog } from "./ConfirmDialog";
import { OptionsDialog } from "./OptionsDialog";
import { SafeCounter } from "./SafeCounter";
import { ScreenHeader } from "./ScreenHeader";
import { TillCounter } from "./TillCounter";
import { useLocale } from "../i18n/useLocale";

type Props = {
  screen: ScreenType;
  id: string;
};

/** One till or safe: its count, with clear and "more options" in the header. */
export function DetailScreen({ screen, id }: Props) {
  const { t } = useTranslation();
  const locale = useLocale();
  const config = useStore(configStore);
  const cashup = useStore(cashupStore);
  const settings = useStore(settingsStore);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);

  const till = screen === "tills" ? config.tills.find((item) => item.id === id) : undefined;
  const safe = screen === "safe" ? config.safes.find((item) => item.id === id) : undefined;
  const item = till ?? safe;

  // A till or safe that no longer exists (removed, or an old link): back to the list.
  useEffect(() => {
    if (!item) goBack({ screen, view: "list" });
  }, [item, screen]);
  if (!item) return null;

  const lastUpdated = (till ? cashup.tills[id] : cashup.safes[id])?.lastUpdated;

  return (
    <>
      <ScreenHeader
        title={item.name}
        subtitle={
          lastUpdated
            ? t("updated", { date: formatDateTime(lastUpdated, locale) })
            : t("notUpdated")
        }
        onBack={() => goBack({ screen, view: "list" })}
      >
        <button
          type="button"
          className="icon-button"
          aria-label={t("clearAll")}
          onClick={() => setConfirmingClear(true)}
        >
          <Trash2 aria-hidden="true" />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={t("moreOptions")}
          onClick={() => setOptionsOpen(true)}
        >
          <EllipsisVertical aria-hidden="true" />
        </button>
      </ScreenHeader>

      {till && (
        <TillCounter
          inputs={cashup.tills[id]?.inputs ?? createDefaultInputs()}
          floatAmount={cashup.floatAmounts[id] ?? till.defaultFloat}
          showWeight={settings.showWeight}
          autoScroll={settings.autoScroll}
          onInputChange={(denomValue, value) => setTillInput(id, denomValue, value)}
          onFloatChange={(amount) => setFloatAmount(id, amount)}
        />
      )}

      {safe && (
        <SafeCounter
          inputs={cashup.safes[id]?.inputs ?? {}}
          others={cashup.safes[id]?.others ?? []}
          onInputChange={(denomValue, value) => setSafeInput(id, denomValue, value)}
          onOthersChange={(others) => setSafeOthers(id, others)}
          onClearRequest={() => setConfirmingClear(true)}
        />
      )}

      <ConfirmDialog
        open={confirmingClear}
        title={till ? t("clearAll") : t("confirmClearAll")}
        message={till ? t("clearAllConfirmation") : t("confirmClearAllMessage")}
        confirmLabel={till ? t("yes") : t("clearAll")}
        onCancel={() => setConfirmingClear(false)}
        onConfirm={() => {
          if (till) clearTill(id);
          else clearSafe(id);
          setConfirmingClear(false);
        }}
      />

      <OptionsDialog
        open={optionsOpen}
        showTillOptions={till !== undefined}
        settings={settings}
        onChange={updateSettings}
        onClose={() => setOptionsOpen(false)}
        onViewHistory={() => {
          setOptionsOpen(false);
          navigate({ screen, view: "history", id });
        }}
      />
    </>
  );
}
