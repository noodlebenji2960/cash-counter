import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { computeTotalCash, quantitiesFromInputs } from "../domain/calculations";
import { denominations } from "../domain/currency";
import { formatDateTime, formatMoney } from "../domain/format";
import { computeSafeTotals } from "../domain/safe";
import type { CashupStates, Config, ScreenType } from "../domain/types";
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
    <ul className="items">
      {items.map((item) => (
        <li key={item.id}>
          <Link className="items__card card" to={{ screen, view: "detail", id: item.id }}>
            <div className="items__text">
              <span className="items__name">{item.name}</span>
              {item.float !== undefined && (
                <>
                  <span className="items__line num">
                    {t("float")}: {formatMoney(item.float, locale)}
                  </span>
                  <span className="items__line num">
                    {/* A till holding less than its float has nothing to bank, not a debt. */}
                    {t("toBank")}: {formatMoney(Math.max(0, item.total - item.float), locale)}
                  </span>
                </>
              )}
              <span className="items__line">
                {item.lastUpdated
                  ? t("updated", { date: formatDateTime(item.lastUpdated, locale) })
                  : t("notUpdated")}
              </span>
            </div>
            <span className="items__total num">{formatMoney(item.total, locale)}</span>
            <ChevronRight className="items__chevron" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
