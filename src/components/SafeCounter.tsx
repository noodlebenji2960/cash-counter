import { Banknote, Coins, StickyNote, X } from "lucide-react";
import { useState, type FocusEvent } from "react";
import { useTranslation } from "react-i18next";
import { sanitizeTotalInput } from "../domain/calculations";
import { denominations } from "../domain/currency";
import { currencySymbol, denominationLabel } from "../domain/format";
import {
  computeSafeTotals,
  isFilledOther,
  safeDenominationTotal,
  sanitizeCount,
} from "../domain/safe";
import type { OtherEntry, SafeInput, SafeInputs } from "../domain/types";
import { generateId } from "../state/actions";
import { Amount } from "./Amount";
import { ConfirmDialog } from "./ConfirmDialog";
import { DenominationGlyph } from "./DenominationGlyph";
import { NumberField } from "./NumberField";
import "./SafeCounter.css";
import { useLocale } from "../i18n/useLocale";

type Props = {
  inputs: SafeInputs;
  others: OtherEntry[];
  onInputChange: (denomValue: number, value: SafeInput) => void;
  onOthersChange: (others: OtherEntry[]) => void;
  /** The user asked to clear everything; the caller confirms first. */
  onClearRequest: () => void;
};

/** Counts a safe: coins in rolls and loose, notes loose, plus anything else worth money. */
export function SafeCounter({
  inputs,
  others,
  onInputChange,
  onOthersChange,
  onClearRequest,
}: Props) {
  const { t } = useTranslation();
  const locale = useLocale();
  const symbol = currencySymbol(locale);

  // There is always one empty row to type a new item into. It keeps its id when it turns
  // into a real item, so the field being typed in stays the same element and keeps focus.
  const [draftId, setDraftId] = useState(generateId);
  const [removing, setRemoving] = useState<string | null>(null);
  const rows: OtherEntry[] = [...others, { id: draftId, name: "", value: "" }];

  const changeOther = (id: string, field: "name" | "value", text: string) => {
    if (id === draftId) {
      onOthersChange([...others, { id, name: "", value: "", [field]: text }]);
      setDraftId(generateId());
    } else {
      onOthersChange(
        others.map((entry) => (entry.id === id ? { ...entry, [field]: text } : entry)),
      );
    }
  };

  // An item emptied out again is dropped once focus leaves its row.
  const pruneEmpty = (event: FocusEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    if (others.some((entry) => !isFilledOther(entry))) onOthersChange(others.filter(isFilledOther));
  };

  const totals = computeSafeTotals(inputs, others, denominations);

  return (
    <div className="safe">
      <table className="safe__table">
        <thead>
          <tr>
            <th scope="col">
              <span className="visually-hidden">{t("denomination")}</span>
            </th>
            <th scope="col">{t("rolls")}</th>
            <th scope="col">{t("loose")}</th>
            <th scope="col">{t("total")}</th>
          </tr>
        </thead>
        <tbody>
          {denominations.map((d) => {
            const input = inputs[d.value] ?? { rolls: "", loose: "" };
            const denomination = denominationLabel(d, locale);
            return (
              <tr key={d.value} data-roll={d.rollColor ?? undefined}>
                <td className="safe__piece">
                  <DenominationGlyph denomination={d} labelled />
                </td>
                <td>
                  {typeof d.rollSizes === "number" && (
                    <NumberField
                      aria-label={t("fieldRolls", { denomination })}
                      title={t("perRoll", { count: d.rollSizes })}
                      value={input.rolls}
                      sanitize={sanitizeCount}
                      onValueChange={(text) => onInputChange(d.value, { ...input, rolls: text })}
                      placeholder="0"
                      maxLength={5}
                    />
                  )}
                </td>
                <td>
                  <NumberField
                    aria-label={t("fieldLoose", { denomination })}
                    value={input.loose}
                    sanitize={sanitizeCount}
                    onValueChange={(text) => onInputChange(d.value, { ...input, loose: text })}
                    placeholder="0"
                    maxLength={6}
                  />
                </td>
                <td className="safe__amount num">
                  <Amount value={safeDenominationTotal(d, input)} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <section className="safe__others">
        <h2 className="safe__heading">{t("otherItems")}</h2>
        {others.filter(isFilledOther).length === 0 && <p className="muted">{t("noOtherItems")}</p>}

        {rows.map((entry, index) => (
          <div className="safe__other" key={entry.id} onBlur={pruneEmpty}>
            <input
              className="input"
              aria-label={t("otherName", { n: index + 1 })}
              placeholder={t("name")}
              value={entry.name}
              maxLength={60}
              onChange={(event) => changeOther(entry.id, "name", event.target.value)}
            />
            <NumberField
              aria-label={t("otherValue", { n: index + 1 })}
              placeholder={t("value", { symbol })}
              decimal
              value={entry.value}
              sanitize={sanitizeTotalInput}
              onValueChange={(text) => changeOther(entry.id, "value", text)}
              maxLength={10}
            />
            <button
              type="button"
              className="icon-button"
              aria-label={`${t("remove")} ${entry.name}`.trim()}
              // The empty row at the end has nothing to remove.
              disabled={entry.id === draftId}
              onClick={() => setRemoving(entry.id)}
            >
              <X aria-hidden="true" />
            </button>
          </div>
        ))}
      </section>

      <section className="safe__totals card">
        <h2 className="safe__heading">{t("totals")}</h2>
        <dl>
          <div>
            <dt>
              <Banknote aria-hidden="true" />
              {t("totalLooseBills")}
            </dt>
            <dd className="num">
              <Amount value={totals.looseBillsTotal} />
            </dd>
          </div>
          <div>
            <dt>
              <Coins aria-hidden="true" />
              {t("totalLooseCoins")}
            </dt>
            <dd className="num">
              <Amount value={totals.looseCoinsTotal} />
            </dd>
          </div>
          <div>
            <dt>
              <StickyNote aria-hidden="true" />
              {t("totalOtherItems")}
            </dt>
            <dd className="num">
              <Amount value={totals.othersTotal} />
            </dd>
          </div>
          <div className="safe__grand">
            <dt>{t("grandTotal")}</dt>
            <dd>
              <Amount value={totals.grandTotal} data-testid="grand-total" />
            </dd>
          </div>
        </dl>
      </section>

      <button
        type="button"
        className="button button--danger button--block"
        onClick={onClearRequest}
      >
        {t("clearAll")}
      </button>

      <ConfirmDialog
        open={removing !== null}
        title={t("confirmRemove")}
        message={t("confirmRemoveMessage")}
        confirmLabel={t("remove")}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          onOthersChange(others.filter((entry) => entry.id !== removing));
          setRemoving(null);
        }}
      />
    </div>
  );
}
