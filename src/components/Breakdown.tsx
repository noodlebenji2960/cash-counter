import { ChevronDown, ChevronUp } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { fromCents, toCents } from "../domain/calculations";
import type { Denomination } from "../domain/currency";
import { formatMoney } from "../domain/format";
import "./Breakdown.css";
import { DenominationGlyph } from "./DenominationGlyph";
import { useLocale } from "../i18n/useLocale";

type Props = {
  title: string;
  /** Pieces per denomination value. */
  breakdown: Record<number, number>;
  total: number;
  denominations: Denomination[];
  defaultOpen?: boolean;
};

/** A fold-away list of which pieces make up an amount (the float, or the banking). */
export function Breakdown({ title, breakdown, total, denominations, defaultOpen = true }: Props) {
  const { t } = useTranslation();
  const locale = useLocale();
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  const rows = denominations.filter((d) => (breakdown[d.value] ?? 0) > 0);

  return (
    <section className="breakdown card">
      <h2 className="breakdown__heading">
        <button
          type="button"
          className="breakdown__toggle"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen(!open)}
        >
          <span>{title}</span>
          {/* Folded away, the heading still says how much it comes to. */}
          {!open && <span className="breakdown__sum num">({formatMoney(total, locale)})</span>}
          {open ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
        </button>
      </h2>

      {open && (
        <table className="breakdown__table" id={bodyId}>
          <thead className="visually-hidden">
            <tr>
              <th scope="col">{t("denomination")}</th>
              <th scope="col">{t("qty")}</th>
              <th scope="col">{t("total")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => {
              const pieces = breakdown[d.value] ?? 0;
              return (
                <tr key={d.value}>
                  <td>
                    <DenominationGlyph denomination={d} labelled />
                  </td>
                  <td className="num">× {pieces}</td>
                  <td className="num">
                    {formatMoney(fromCents(pieces * toCents(d.value)), locale)}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={2}>
                {t("total")}
              </th>
              <td className="num">{formatMoney(total, locale)}</td>
            </tr>
          </tfoot>
        </table>
      )}
    </section>
  );
}
