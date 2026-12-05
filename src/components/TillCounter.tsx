import { TriangleAlert } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { splitFloat } from "../domain/breakdown";
import { denominations } from "../domain/currency";
import { currencySymbol, formatMoney } from "../domain/format";
import { moneyOnly, parseCents, plainAmount, type Cents } from "../domain/money";
import { piecesTotal, tillPieces, type TillRow, type TillRows } from "../domain/till";
import { useLocale } from "../i18n/useLocale";
import { Amount } from "./Amount";
import { Breakdown } from "./Breakdown";
import { DenominationGrid } from "./DenominationGrid";
import { NumberField } from "./NumberField";
import "./TillCounter.css";

type Props = {
  rows: TillRows;
  /** What the till is meant to keep. */
  float: Cents;
  showWeight: boolean;
  autoScroll: boolean;
  onRowChange: (key: string, row: TillRow) => void;
  onFloatChange: (cents: Cents) => void;
};

/** A whole amount without its decimals ("100"), anything else in full ("75.50"). */
const floatText = (cents: Cents): string =>
  cents % 100 === 0 ? String(cents / 100) : plainAmount(cents);

/** Counts one till and shows what stays as the float and what goes to the bank. */
export function TillCounter({
  rows,
  float,
  showWeight,
  autoScroll,
  onRowChange,
  onFloatChange,
}: Props) {
  const { t } = useTranslation();
  const locale = useLocale();

  const { total, split } = useMemo(() => {
    const pieces = tillPieces(rows, denominations);
    return {
      total: piecesTotal(pieces, denominations),
      split: splitFloat(pieces, denominations, float),
    };
  }, [rows, float]);

  return (
    <div className="till">
      <DenominationGrid
        rows={rows}
        showWeight={showWeight}
        autoScroll={autoScroll}
        onRowChange={onRowChange}
      />

      <div className="till__side">
        {/* On a phone this is a strip that stays at the top of the screen while the rows
            scroll under it, so the total is in view however far down the count is. */}
        <dl className="till__total band">
          <div>
            <dt className="caps">{t("totalCash")}</dt>
            <dd>
              <Amount value={total} data-testid="total-cash" />
            </dd>
          </div>
          <div>
            <dt className="caps">{t("toBank")}</dt>
            <dd>
              <Amount value={split.bankTotal} data-testid="to-bank" />
            </dd>
          </div>
        </dl>

        <div className="till__results">
          <label className="till__float card">
            <span>{t("floatTarget", { symbol: currencySymbol(locale) })}</span>
            <NumberField
              decimal
              value={floatText(float)}
              sanitize={moneyOnly}
              onValueChange={(text) => onFloatChange(parseCents(text))}
              maxLength={8}
              enterKeyHint="done"
            />
          </label>

          {/* Still counting, or a till that really is short: said plainly, not as an error. */}
          {split.outcome === "short" && total > 0 && (
            <p className="till__note card">
              {t("floatShort", { amount: formatMoney(float - total, locale) })}
            </p>
          )}

          {split.outcome === "over" && (
            <p className="till__warning">
              <TriangleAlert aria-hidden="true" />
              <span>
                {t("floatOver", {
                  target: formatMoney(float, locale),
                  nearest: formatMoney(split.floatTotal, locale),
                  over: formatMoney(split.floatTotal - float, locale),
                })}
              </span>
            </p>
          )}

          <Breakdown
            title={t("floatBreakdown")}
            pieces={split.float}
            total={split.floatTotal}
            defaultOpen={false}
          />
          <Breakdown title={t("bankBreakdown")} pieces={split.bank} total={split.bankTotal} />
        </div>
      </div>
    </div>
  );
}
