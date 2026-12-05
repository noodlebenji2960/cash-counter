import { useRef, type FocusEvent, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { sanitizeQtyInput, sanitizeTotalInput, validateTillRow } from "../domain/calculations";
import { denominations, type Denomination } from "../domain/currency";
import { denominationLabel } from "../domain/format";
import type { TillInputs } from "../domain/types";
import { motionAllowed } from "../state/motion";
import { DenominationGlyph } from "./DenominationGlyph";
import "./DenominationGrid.css";
import { NumberField } from "./NumberField";
import { useLocale } from "../i18n/useLocale";

type Field = "qty" | "weight" | "total";

type Props = {
  inputs: TillInputs;
  showWeight: boolean;
  /** Bring the row being typed in to the top of the screen, clear of the keyboard. */
  autoScroll: boolean;
  onQtyChange: (denomValue: number, text: string) => void;
  onWeightChange: (denomValue: number, text: string) => void;
  onTotalChange: (denomValue: number, text: string) => void;
};

/** One row per denomination: how many, optionally how heavy, and what that adds up to. */
export function DenominationGrid({
  inputs,
  showWeight,
  autoScroll,
  onQtyChange,
  onWeightChange,
  onTotalChange,
}: Props) {
  const { t } = useTranslation();
  const locale = useLocale();
  const gridRef = useRef<HTMLDivElement>(null);

  const focusField = (d: Denomination | undefined, field: Field): boolean => {
    const target = d && gridRef.current?.querySelector<HTMLInputElement>(`#${fieldId(d, field)}`);
    if (!target || target.disabled) return false;
    target.focus();
    return true;
  };

  // Enter walks the grid the way a count goes: across the row, then down to the next one.
  const onEnter = (index: number, field: Field) => (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const d = denominations[index];
    if (field === "qty" && showWeight && focusField(d, "weight")) return;
    if (field !== "total" && focusField(d, "total")) return;
    if (!focusField(denominations[index + 1], "qty")) event.currentTarget.blur();
  };

  const onFocus = (event: FocusEvent<HTMLInputElement>) => {
    if (!autoScroll) return;
    event.currentTarget
      .closest(".grid__row")
      ?.scrollIntoView({ block: "start", behavior: motionAllowed() ? "smooth" : "auto" });
  };

  return (
    <div className={`grid ${showWeight ? "grid--weight" : ""}`} ref={gridRef}>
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
        const input = inputs[d.value];
        const { valid, weightValid } = validateTillRow(d, input);
        const denomination = denominationLabel(d, locale);
        // A row at zero shows as empty: quicker to read down the column.
        const shown = (text: string | undefined) =>
          text === undefined || text === "0" ? "" : text;
        const isLast = index === denominations.length - 1;

        return (
          <div className="grid__row" key={d.value} data-roll={d.rollColor ?? undefined}>
            <DenominationGlyph denomination={d} />

            <NumberField
              id={fieldId(d, "qty")}
              aria-label={t("fieldQty", { denomination })}
              value={shown(input?.qty)}
              sanitize={sanitizeQtyInput}
              onValueChange={(text) => onQtyChange(d.value, text)}
              onKeyDown={onEnter(index, "qty")}
              onFocus={onFocus}
              invalid={!valid}
              placeholder="0"
              maxLength={6}
              enterKeyHint="next"
            />
            <span className="grid__equals" aria-hidden="true">
              =
            </span>

            {showWeight && (
              <>
                <NumberField
                  id={fieldId(d, "weight")}
                  aria-label={t("fieldWeight", { denomination })}
                  decimal
                  value={shown(input?.weight)}
                  sanitize={sanitizeTotalInput}
                  onValueChange={(text) => onWeightChange(d.value, text)}
                  onKeyDown={onEnter(index, "weight")}
                  onFocus={onFocus}
                  invalid={!weightValid}
                  disabled={!d.weight}
                  placeholder={d.weight ? "0" : "–"}
                  maxLength={8}
                  enterKeyHint="next"
                />
                <span className="grid__equals" aria-hidden="true">
                  =
                </span>
              </>
            )}

            <NumberField
              id={fieldId(d, "total")}
              aria-label={t("fieldTotal", { denomination })}
              className="grid__total"
              decimal
              value={shown(input?.total)}
              sanitize={sanitizeTotalInput}
              onValueChange={(text) => onTotalChange(d.value, text)}
              onKeyDown={onEnter(index, "total")}
              onFocus={onFocus}
              invalid={!valid}
              placeholder="0.00"
              maxLength={10}
              enterKeyHint={isLast ? "done" : "next"}
            />
          </div>
        );
      })}
    </div>
  );
}

/** Ids are built from cents: the dot in "0.5" would need escaping in a selector. */
const fieldId = (d: Denomination, field: Field): string =>
  `till-${Math.round(d.value * 100)}-${field}`;
