import { TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  calcFromQty,
  calcFromTotal,
  calcFromWeight,
  computeBreakdown,
  computeTotalCash,
  quantitiesFromInputs,
  sanitizeTotalInput,
} from "../domain/calculations";
import { denominations, findDenomination } from "../domain/currency";
import { currencySymbol, formatMoney } from "../domain/format";
import type { TillInput, TillInputs } from "../domain/types";
import { Amount } from "./Amount";
import { Breakdown } from "./Breakdown";
import { DenominationGrid } from "./DenominationGrid";
import { NumberField } from "./NumberField";
import "./TillCounter.css";
import { useLocale } from "../i18n/useLocale";

/** A float above this is a typing accident. */
const MAX_FLOAT = 99_999;

type Props = {
  inputs: TillInputs;
  floatAmount: number;
  showWeight: boolean;
  autoScroll: boolean;
  onInputChange: (denomValue: number, value: TillInput) => void;
  onFloatChange: (amount: number) => void;
};

/** Counts one till and shows what stays as the float and what goes to the bank. */
export function TillCounter({
  inputs,
  floatAmount,
  showWeight,
  autoScroll,
  onInputChange,
  onFloatChange,
}: Props) {
  const { t } = useTranslation();
  const locale = useLocale();

  const quantities = quantitiesFromInputs(inputs, denominations);
  const totalCash = computeTotalCash(quantities, denominations);
  const { bankBreakdown, floatBreakdown, floatTotal, bankTotal, isFloatExact } = computeBreakdown(
    quantities,
    denominations,
    floatAmount,
  );

  const handleFloat = (text: string) => {
    const parsed = parseFloat(text);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= MAX_FLOAT) onFloatChange(parsed);
    else if (text === "") onFloatChange(0);
  };

  return (
    <div className="till">
      <DenominationGrid
        inputs={inputs}
        showWeight={showWeight}
        autoScroll={autoScroll}
        onQtyChange={(value, text) =>
          onInputChange(value, calcFromQty(value, text, findDenomination(value)))
        }
        onTotalChange={(value, text) =>
          onInputChange(value, calcFromTotal(value, text, findDenomination(value)))
        }
        onWeightChange={(value, text) =>
          onInputChange(value, calcFromWeight(value, text, findDenomination(value)))
        }
      />

      <div className="till__results">
        <section className="till__summary">
          <p className="till__total">
            <span>{t("totalCash")}</span>
            <strong>
              <Amount value={totalCash} data-testid="total-cash" />
            </strong>
          </p>

          <label className="till__float card">
            <span>{t("floatTarget", { symbol: currencySymbol(locale) })}</span>
            <NumberField
              decimal
              value={String(floatAmount)}
              sanitize={sanitizeTotalInput}
              onValueChange={handleFloat}
              maxLength={8}
              enterKeyHint="done"
            />
          </label>

          {!isFloatExact && totalCash > 0 && (
            <output className="till__warning">
              <TriangleAlert aria-hidden="true" />
              <span>
                {t("cannotBuildFloat", {
                  floatAmount: formatMoney(floatAmount, locale),
                  totalCash: formatMoney(totalCash, locale),
                })}
              </span>
            </output>
          )}
        </section>

        <Breakdown
          title={t("floatBreakdown")}
          breakdown={floatBreakdown}
          total={floatTotal}
          denominations={denominations}
          defaultOpen={false}
        />
        <Breakdown
          title={t("bankBreakdown")}
          breakdown={bankBreakdown}
          total={bankTotal}
          denominations={denominations}
        />
      </div>
    </div>
  );
}
