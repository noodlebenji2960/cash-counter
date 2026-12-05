import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { splitFloat } from "../domain/breakdown";
import { denominations } from "../domain/currency";
import { formatDateTime, formatMoney } from "../domain/format";
import { safeTotals } from "../domain/safe";
import { piecesTotal, tillPieces } from "../domain/till";
import type { Cashup, Config, ScreenType } from "../domain/types";
import { useLocale } from "../i18n/useLocale";
import { DEFAULT_FLOAT } from "../state/stores";
import { Amount } from "./Amount";
import "./ItemList.css";
import { Link } from "./Link";

type Props = {
  screen: ScreenType;
  config: Config;
  cashup: Cashup;
};

/** The tills, or the safes, each with what was last counted in it. */
export function ItemList({ screen, config, cashup }: Props) {
  const { t } = useTranslation();
  const locale = useLocale();

  const items =
    screen === "tills"
      ? config.tills.map((till) => {
          const count = cashup.tills[till.id];
          const pieces = tillPieces(count?.rows, denominations);
          const float = cashup.floats[till.id] ?? DEFAULT_FLOAT;
          return {
            ...till,
            total: piecesTotal(pieces, denominations),
            // The same split the till's own screen shows, so the two can never disagree.
            till: { float, toBank: splitFloat(pieces, denominations, float).bankTotal },
            lastUpdated: count?.lastUpdated,
          };
        })
      : config.safes.map((safe) => {
          const count = cashup.safes[safe.id];
          return {
            ...safe,
            total: safeTotals(count?.rows, count?.others, denominations).grandTotal,
            till: undefined,
            lastUpdated: count?.lastUpdated,
          };
        });

  return (
    <ul className="tiles">
      {items.map((item, index) => (
        // --i staggers the entrance: each tile starts a moment after the one before it.
        <li key={item.id} style={{ "--i": index } as CSSProperties}>
          <Link className="tile pressable" to={{ screen, view: "detail", id: item.id }}>
            <Amount className="tile__total" value={item.total} />
            <span className="tile__name">{item.name}</span>
            {item.till && (
              <>
                <span className="tile__line num">
                  {t("float")}: {formatMoney(item.till.float, locale)}
                </span>
                <span className="tile__line num">
                  {t("toBank")}: {formatMoney(item.till.toBank, locale)}
                </span>
              </>
            )}
            <span className="tile__line">
              {item.lastUpdated
                ? t("updated", { date: formatDateTime(item.lastUpdated, locale) })
                : t("notUpdated")}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
