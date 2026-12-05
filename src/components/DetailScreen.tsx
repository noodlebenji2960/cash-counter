import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "../domain/format";
import { isFilledOther } from "../domain/safe";
import type { SafeCount, TillCount } from "../domain/types";
import type { ScreenType } from "../domain/types";
import { useLocale } from "../i18n/useLocale";
import {
  clearSafe,
  clearTill,
  setFloat,
  setSafeOthers,
  setSafeRow,
  setTillRow,
  updateSettings,
} from "../state/actions";
import { useStore } from "../state/persistentStore";
import { goBack, navigate } from "../state/route";
import { DEFAULT_FLOAT, cashupStore, configStore, settingsStore } from "../state/stores";
import { ConfirmDialog } from "./ConfirmDialog";
import { FloatDialog } from "./FloatDialog";
import { MoreIcon } from "./MoreIcon";
import { OptionsDialog } from "./OptionsDialog";
import { SafeCounter } from "./SafeCounter";
import { ScreenHeader } from "./ScreenHeader";
import { TillCounter } from "./TillCounter";

type Props = {
  screen: ScreenType;
  id: string;
};

/** Whether there is anything to clear: a figure in a row, or an item with a name or value. */
function hasCount(count: TillCount | SafeCount | undefined): boolean {
  if (!count) return false;
  const rows = Object.values(count.rows).some(
    (row) =>
      ("qty" in row &&
        (row.qty > 0 || row.typedTotal !== undefined || row.typedWeight !== undefined)) ||
      ("rolls" in row && (row.rolls > 0 || row.loose > 0)),
  );
  return rows || ("others" in count && count.others.some(isFilledOther));
}

/** One till or safe: its count, with clear and "more options" in the header. */
export function DetailScreen({ screen, id }: Props) {
  const { t } = useTranslation();
  const locale = useLocale();
  const config = useStore(configStore);
  const cashup = useStore(cashupStore);
  const settings = useStore(settingsStore);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [floatOpen, setFloatOpen] = useState(false);

  const isTill = screen === "tills";
  const item = config[screen].find((candidate) => candidate.id === id);

  // A till or safe that no longer exists (removed, or an old link): back to the list.
  useEffect(() => {
    if (!item) goBack({ view: "list", screen });
  }, [item, screen]);
  if (!item) return null;

  const count = isTill ? cashup.tills[id] : cashup.safes[id];
  const lastUpdated = count?.lastUpdated;
  const float = cashup.floats[id] ?? DEFAULT_FLOAT;

  return (
    <>
      <ScreenHeader
        title={item.name}
        subtitle={
          lastUpdated
            ? t("updated", { date: formatDateTime(lastUpdated, locale) })
            : t("notUpdated")
        }
        onBack={() => goBack({ view: "list", screen })}
      >
        <button
          type="button"
          className="icon-button"
          aria-label={t("clearAll")}
          // Nothing counted, nothing to clear.
          disabled={!hasCount(count)}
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
          <MoreIcon />
        </button>
      </ScreenHeader>

      {isTill ? (
        <TillCounter
          rows={cashup.tills[id]?.rows ?? {}}
          float={float}
          showWeight={settings.showWeight}
          autoScroll={settings.autoScroll}
          onRowChange={(key, row) => setTillRow(id, key, row)}
          onEditFloat={() => setFloatOpen(true)}
        />
      ) : (
        <SafeCounter
          rows={cashup.safes[id]?.rows ?? {}}
          others={cashup.safes[id]?.others ?? []}
          onRowChange={(key, row) => setSafeRow(id, key, row)}
          onOthersChange={(others) => setSafeOthers(id, others)}
        />
      )}

      <ConfirmDialog
        open={confirmingClear}
        title={t("clearAll")}
        message={t("clearAllMessage", { name: item.name })}
        confirmLabel={t("clearAll")}
        onCancel={() => setConfirmingClear(false)}
        onConfirm={() => {
          if (isTill) clearTill(id);
          else clearSafe(id);
          setConfirmingClear(false);
        }}
      />

      {isTill && (
        <FloatDialog
          open={floatOpen}
          tillName={item.name}
          float={float}
          onChange={(cents) => setFloat(id, cents)}
          onClose={() => setFloatOpen(false)}
        />
      )}

      <OptionsDialog
        open={optionsOpen}
        showTillOptions={isTill}
        settings={settings}
        onChange={updateSettings}
        onClose={() => setOptionsOpen(false)}
        onViewHistory={() => {
          setOptionsOpen(false);
          navigate({ view: "history", series: screen });
        }}
      />
    </>
  );
}
