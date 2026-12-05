import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { computeTotalCash, quantitiesFromInputs } from "../domain/calculations";
import { denominations } from "../domain/currency";
import { formatDateTime, formatMoney } from "../domain/format";
import { computeSafeTotals } from "../domain/safe";
import type { CashupStates, Config, ScreenType } from "../domain/types";
import { Amount } from "./Amount";
import "./ItemList.css";
import { Link } from "./Link";
import { useLocale } from "../i18n/useLocale";

type Props = {
  screen: ScreenType;
  config: Config;
  cashup: CashupStates;
};

/** The tills, or the safes, each with what was last counted in it. */
export function ItemList({ screen, config, cashup }: Props) {
  const { t } = useTranslation();
  const locale = useLocale();

  const items =
    screen === "tills"
      ? config.tills.map((till) => {
          const entry = cashup.tills[till.id];
          const total = computeTotalCash(
            quantitiesFromInputs(entry?.inputs, denominations),
            denominations,
          );
          const float = cashup.floatAmounts[till.id] ?? till.defaultFloat;
          return { ...till, total, float, lastUpdated: entry?.lastUpdated };
        })
      : config.safes.map((safe) => {
          const entry = cashup.safes[safe.id];
          const total = computeSafeTotals(entry?.inputs, entry?.others, denominations).grandTotal;
          return { ...safe, total, float: undefined, lastUpdated: entry?.lastUpdated };
        });

  return (
    <ul className="tiles">
      {items.map((item, index) => (
        // --i staggers the entrance: each tile starts a moment after the one before it.
        <li key={item.id} style={{ "--i": index } as CSSProperties}>
          <Link className="tile pressable" to={{ screen, view: "detail", id: item.id }}>
            <Amount className="tile__total" value={item.total} />
            <span className="tile__name">{item.name}</span>
            {item.float !== undefined && (
              <>
                <span className="tile__line num">
                  {t("float")}: {formatMoney(item.float, locale)}
                </span>
                <span className="tile__line num">
                  {/* A till holding less than its float has nothing to bank, not a debt. */}
                  {t("toBank")}: {formatMoney(Math.max(0, item.total - item.float), locale)}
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
