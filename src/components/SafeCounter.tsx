import { Banknote, Coins, StickyNote, X } from "lucide-react";
import { useState, type FocusEvent } from "react";
import { useTranslation } from "react-i18next";
import { denomKey, denominations } from "../domain/currency";
import { currencySymbol, denominationLabel } from "../domain/format";
import { digitsOnly, moneyOnly, parseCents, parseQty, plainAmount } from "../domain/money";
import {
  EMPTY_SAFE_ROW,
  isFilledOther,
  safeRowTotal,
  safeTotals,
  type OtherItem,
  type SafeRow,
  type SafeRows,
} from "../domain/safe";
import { useLocale } from "../i18n/useLocale";
import { generateId } from "../state/actions";
import { Amount } from "./Amount";
import { ConfirmDialog } from "./ConfirmDialog";
import { DenominationGlyph } from "./DenominationGlyph";
import { enterMovesDown } from "./fieldNav";
import { NumberField } from "./NumberField";
import "./SafeCounter.css";

type Props = {
  rows: SafeRows;
  others: OtherItem[];
  onRowChange: (key: string, row: SafeRow) => void;
  onOthersChange: (others: OtherItem[]) => void;
};

/** A count as a field shows it: nothing for zero, which reads quicker down a column. */
const countText = (count: number): string => (count > 0 ? String(count) : "");

/** Counts a safe: coins in rolls and loose, notes loose, plus anything else worth money. */
export function SafeCounter({ rows, others, onRowChange, onOthersChange }: Props) {
  const { t } = useTranslation();
  const locale = useLocale();
  const symbol = currencySymbol(locale);

  // There is always one empty row to type a new item into. It keeps its id when it turns
  // into a real item, so the field being typed in stays the same element and keeps focus.
  const [draftId, setDraftId] = useState(generateId);
  const [removing, setRemoving] = useState<string | null>(null);
  const items: OtherItem[] = [...others, { id: draftId, name: "", cents: 0 }];

  const changeOther = (id: string, change: Partial<OtherItem>) => {
    if (id === draftId) {
      onOthersChange([...others, { id, name: "", cents: 0, ...change }]);
      setDraftId(generateId());
    } else {
      onOthersChange(others.map((item) => (item.id === id ? { ...item, ...change } : item)));
    }
  };

  // An item emptied out again is dropped once focus leaves its row.
  const pruneEmpty = (event: FocusEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    if (others.some((item) => !isFilledOther(item))) onOthersChange(others.filter(isFilledOther));
  };

  const totals = safeTotals(rows, others, denominations);

  return (
    <div className="safe">
      <table className="safe__table" data-columns>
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
            const key = denomKey(d);
            const row = rows[key] ?? EMPTY_SAFE_ROW;
            const denomination = denominationLabel(d, locale);
            return (
              <tr key={key} data-roll={d.rollColor ?? undefined}>
                <td className="safe__piece">
                  <DenominationGlyph denomination={d} labelled />
                </td>
                <td>
                  {d.rollSize !== null && (
                    <>
                      <NumberField
                        aria-label={t("fieldRolls", { denomination })}
                        aria-describedby={`safe-${key}-roll`}
                        value={countText(row.rolls)}
                        sanitize={digitsOnly}
                        onValueChange={(text) =>
                          onRowChange(key, { ...row, rolls: parseQty(text) })
                        }
                        onKeyDown={enterMovesDown}
                        data-column="rolls"
                        placeholder="0"
                        maxLength={5}
                        enterKeyHint="next"
                      />
                      {/* How many coins a roll holds, where a finger can see it. */}
                      <span className="safe__roll" id={`safe-${key}-roll`}>
                        <span aria-hidden="true">× {d.rollSize}</span>
                        <span className="visually-hidden">
                          {t("perRoll", { count: d.rollSize })}
                        </span>
                      </span>
                    </>
                  )}
                </td>
                <td>
                  <NumberField
                    aria-label={t("fieldLoose", { denomination })}
                    value={countText(row.loose)}
                    sanitize={digitsOnly}
                    onValueChange={(text) => onRowChange(key, { ...row, loose: parseQty(text) })}
                    onKeyDown={enterMovesDown}
                    data-column="loose"
                    placeholder="0"
                    maxLength={6}
                    enterKeyHint="next"
                  />
                </td>
                <td className="safe__amount num">
                  <Amount value={safeRowTotal(d, row)} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <section className="safe__others">
        <h2 className="safe__heading">{t("otherItems")}</h2>
        {others.filter(isFilledOther).length === 0 && <p className="muted">{t("noOtherItems")}</p>}

        {items.map((item, index) => (
          <div className="safe__other" key={item.id} onBlur={pruneEmpty}>
            <input
              className="input"
              aria-label={t("otherName", { n: index + 1 })}
              placeholder={t("name")}
              value={item.name}
              maxLength={60}
              enterKeyHint="next"
              onChange={(event) => changeOther(item.id, { name: event.target.value })}
            />
            <NumberField
              aria-label={t("otherValue", { n: index + 1 })}
              placeholder={t("value", { symbol })}
              decimal
              value={item.cents > 0 ? plainAmount(item.cents) : ""}
              sanitize={moneyOnly}
              onValueChange={(text) => changeOther(item.id, { cents: parseCents(text) })}
              maxLength={10}
              enterKeyHint="done"
            />
            <button
              type="button"
              className="icon-button"
              aria-label={`${t("remove")} ${item.name}`.trim()}
              // The empty row at the end has nothing to remove.
              disabled={item.id === draftId}
              onClick={() => setRemoving(item.id)}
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
              <Amount value={totals.looseNotes} />
            </dd>
          </div>
          <div>
            <dt>
              <Coins aria-hidden="true" />
              {t("totalLooseCoins")}
            </dt>
            <dd className="num">
              <Amount value={totals.looseCoins} />
            </dd>
          </div>
          <div>
            <dt>
              <StickyNote aria-hidden="true" />
              {t("totalOtherItems")}
            </dt>
            <dd className="num">
              <Amount value={totals.others} />
            </dd>
          </div>
          <div className="safe__grand band">
            <dt className="caps">{t("grandTotal")}</dt>
            <dd>
              <Amount value={totals.grandTotal} data-testid="grand-total" />
            </dd>
          </div>
        </dl>
      </section>

      <ConfirmDialog
        open={removing !== null}
        title={t("confirmRemove")}
        message={t("confirmRemoveMessage")}
        confirmLabel={t("remove")}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          onOthersChange(others.filter((item) => item.id !== removing));
          setRemoving(null);
        }}
      />
    </div>
  );
}
