import { useTranslation } from "react-i18next";
import { denomKey, denominations } from "../domain/currency";
import { formatMoney } from "../domain/format";
import type { Pieces } from "../domain/money";
import { useLocale } from "../i18n/useLocale";
import { DenominationGlyph } from "./DenominationGlyph";
import "./PiecesTable.css";

type Props = {
  /** What the table lists, for screen readers ("Float breakdown"). */
  caption: string;
  pieces: Pieces;
};

/**
 * Which pieces make up an amount (the float, or the banking). What they come to is on the
 * button that opened it.
 */
export function PiecesTable({ caption, pieces }: Props) {
  const { t } = useTranslation();
  const locale = useLocale();
  const rows = denominations.filter((d) => (pieces[denomKey(d)] ?? 0) > 0);

  return (
    <table className="pieces">
      <caption className="visually-hidden">{caption}</caption>
      <thead className="visually-hidden">
        <tr>
          <th scope="col">{t("denomination")}</th>
          <th scope="col">{t("qty")}</th>
          <th scope="col">{t("total")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((d) => {
          const count = pieces[denomKey(d)] ?? 0;
          return (
            <tr key={d.cents} data-roll={d.rollColor ?? undefined}>
              <td>
                <DenominationGlyph denomination={d} labelled />
              </td>
              <td className="num">× {count}</td>
              <td className="num selectable">{formatMoney(count * d.cents, locale)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
