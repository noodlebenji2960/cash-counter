import { useState, type FocusEvent } from "react";
import { useTranslation } from "react-i18next";
import { denomKey, denominations, type Denomination } from "../domain/currency";
import { denominationLabel, formatNumber } from "../domain/format";
import { MAX_QTY, decimalOnly, digitsOnly, moneyOnly } from "../domain/money";
import {
  rowFromQty,
  rowFromTotal,
  rowFromWeight,
  rowProblem,
  rowText,
  type RowProblem,
  type TillRow,
  type TillRows,
} from "../domain/till";
import { useLocale } from "../i18n/useLocale";
import { motionAllowed } from "../state/motion";
import { DenominationGlyph } from "./DenominationGlyph";
import "./DenominationGrid.css";
import { enterMovesDown } from "./fieldNav";
import { NumberField } from "./NumberField";

type Props = {
  rows: TillRows;
  showWeight: boolean;
  /** Bring the row being typed in to the top of the screen, clear of the keyboard. */
  autoScroll: boolean;
  onRowChange: (key: string, row: TillRow) => void;
};

/** One row per denomination: how many, optionally how heavy, and what that adds up to. */
export function DenominationGrid({ rows, showWeight, autoScroll, onRowChange }: Props) {
  const { t } = useTranslation();
  const locale = useLocale();
  // A row is only told it is wrong once the typist has left it: "15" is not a mistake on
  // the way to "150".
  const [typingIn, setTypingIn] = useState<string | null>(null);

  const explain = (d: Denomination, problem: RowProblem): string => {
    const denomination = denominationLabel(d, locale);
    if (problem.kind === "weightBetween") return t("problemWeight", problem);
    if (problem.kind === "tooMany")
      return t("problemTooMany", { max: formatNumber(MAX_QTY, locale) });
    return t(d.kind === "coin" ? "problemTotalCoins" : "problemTotalNotes", { denomination });
  };

  return (
    <div className={`grid ${showWeight ? "grid--weight" : ""}`} data-columns>
      <div className="grid__row grid__head" aria-hidden="true">
        <span />
        <span>{t("qty")}</span>
        <span />
        {showWeight && (
          <>
            <span>{t("weightGrams")}</span>
            <span />
          </>
        )}
        <span>{t("total")}</span>
      </div>

      {denominations.map((d, index) => {
        const key = denomKey(d);
        const row = rows[key];
        const shown = rowText(d, row);
        const denomination = denominationLabel(d, locale);
        const problem = typingIn === key ? undefined : rowProblem(d, row, showWeight);
        const problemId = `till-${key}-problem`;
        const enterKeyHint = index === denominations.length - 1 ? "done" : "next";

        const onFocus = (event: FocusEvent<HTMLDivElement>) => {
          setTypingIn(key);
          if (autoScroll) {
            event.currentTarget.scrollIntoView({
              block: "start",
              behavior: motionAllowed() ? "smooth" : "auto",
            });
          }
        };

        return (
          <div
            className="grid__row"
            key={key}
            data-roll={d.rollColor ?? undefined}
            onFocus={onFocus}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setTypingIn(null);
            }}
          >
            <DenominationGlyph denomination={d} />

            <NumberField
              id={`till-${key}-qty`}
              aria-label={t("fieldQty", { denomination })}
              value={shown.qty}
              sanitize={digitsOnly}
              onValueChange={(text) => onRowChange(key, rowFromQty(text))}
              onKeyDown={enterMovesDown}
              data-column="qty"
              placeholder="0"
              maxLength={6}
              enterKeyHint={enterKeyHint}
            />
            <span className="grid__equals" aria-hidden="true">
              =
            </span>

            {showWeight && (
              <>
                <NumberField
                  id={`till-${key}-weight`}
                  aria-label={t("fieldWeight", { denomination })}
                  aria-describedby={problem?.kind === "weightBetween" ? problemId : undefined}
                  decimal
                  value={shown.weight}
                  sanitize={decimalOnly}
                  onValueChange={(text) => onRowChange(key, rowFromWeight(d, text))}
                  onKeyDown={enterMovesDown}
                  data-column="weight"
                  invalid={problem?.kind === "weightBetween"}
                  disabled={!d.weight}
                  placeholder={d.weight ? "0" : "–"}
                  maxLength={8}
                  enterKeyHint={enterKeyHint}
                />
                <span className="grid__equals" aria-hidden="true">
                  =
                </span>
              </>
            )}

            <NumberField
              id={`till-${key}-total`}
              aria-label={t("fieldTotal", { denomination })}
              aria-describedby={problem && problem.kind !== "weightBetween" ? problemId : undefined}
              className="grid__total"
              decimal
              value={shown.total}
              sanitize={moneyOnly}
              onValueChange={(text) => onRowChange(key, rowFromTotal(d, text))}
              onKeyDown={enterMovesDown}
              data-column="total"
              invalid={problem !== undefined && problem.kind !== "weightBetween"}
              placeholder="0.00"
              maxLength={10}
              enterKeyHint={enterKeyHint}
            />

            {problem && (
              <p className="grid__problem" id={problemId} role="alert">
                {explain(d, problem)}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
