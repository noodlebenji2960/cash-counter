import { useState, type CSSProperties, type FocusEvent } from "react";
import { useTranslation } from "react-i18next";
import { denomKey, type Denomination } from "../domain/currency";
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
import "./CountRows.css";
import { DenominationGlyph } from "./DenominationGlyph";
import { enterMovesDown } from "./fieldNav";
import { NumberField } from "./NumberField";

type Props = {
  /** The notes, or the coins. */
  denominations: Denomination[];
  /** These are the last rows of the count: the keypad's key on the last one says "done". */
  endsCount?: boolean;
  rows: TillRows;
  /** Weights can only be typed for coins. */
  showWeight: boolean;
  /** Bring the row being typed in to the top of the screen, clear of the keyboard. */
  autoScroll: boolean;
  onRowChange: (key: string, row: TillRow) => void;
};

/** One row per denomination: how many, optionally how heavy, and what that adds up to. */
export function DenominationGrid({
  denominations,
  endsCount = false,
  rows,
  showWeight,
  autoScroll,
  onRowChange,
}: Props) {
  const { t } = useTranslation();
  const locale = useLocale();
  const weights = showWeight && denominations.some((d) => d.weight > 0);
  // A row is only told it is wrong once the typist has left it: "15" is not a mistake on
  // the way to "150".
  const [typingIn, setTypingIn] = useState<string | null>(null);

  const explain = (d: Denomination, problem: RowProblem): string => {
    const denomination = denominationLabel(d, locale);
    if (problem.kind === "weightBetween") return t("problemWeight", problem);
    if (problem.kind === "tooMany") {
      return t("problemTooMany", { max: formatNumber(MAX_QTY, locale) });
    }
    return t(d.kind === "coin" ? "problemTotalCoins" : "problemTotalNotes", { denomination });
  };

  const columns = weights
    ? "48px minmax(0, 1fr) 0.75rem minmax(0, 1fr) 0.75rem minmax(0, 1fr)"
    : "48px minmax(0, 1fr) 0.75rem minmax(0, 1fr)";

  return (
    <div className="rows" style={{ "--columns": columns } as CSSProperties}>
      <div className="rows__head" aria-hidden="true">
        <span />
        <span>{t("qty")}</span>
        <span />
        {weights && (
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
        const problem = typingIn === key ? undefined : rowProblem(d, row, weights);
        const problemId = `till-${key}-problem`;
        const enterKeyHint = endsCount && index === denominations.length - 1 ? "done" : "next";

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
            className="row"
            key={key}
            data-roll={d.rollColor ?? undefined}
            onFocus={onFocus}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setTypingIn(null);
            }}
          >
            <span className="row__picture">
              <DenominationGlyph denomination={d} />
            </span>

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
            <span className="row__equals" aria-hidden="true">
              =
            </span>

            {weights && (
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
                  placeholder="0"
                  maxLength={8}
                  enterKeyHint={enterKeyHint}
                />
                <span className="row__equals" aria-hidden="true">
                  =
                </span>
              </>
            )}

            <NumberField
              id={`till-${key}-total`}
              aria-label={t("fieldTotal", { denomination })}
              aria-describedby={problem && problem.kind !== "weightBetween" ? problemId : undefined}
              className="row__total"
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
              <p className="row__problem" id={problemId} role="alert">
                {explain(d, problem)}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
