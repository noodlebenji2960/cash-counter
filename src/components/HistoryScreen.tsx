import { Table } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { denominations, denomKey } from "../domain/currency";
import { denominationLabel, formatDateTime, formatMoney } from "../domain/format";
import { historySeries, type SeriesKey } from "../domain/history";
import type { ScreenType } from "../domain/types";
import { useStore } from "../state/persistentStore";
import { goBack } from "../state/route";
import { historyStore } from "../state/stores";
import { HistoryChart } from "./HistoryChart";
import "./HistoryScreen.css";
import { ScreenHeader } from "./ScreenHeader";
import { useLocale } from "../i18n/useLocale";

type Props = {
  /** Where Back leads: the till or safe the history was opened from. */
  screen: ScreenType;
  id: string;
};

/** How the cash in the tills has changed from count to count. */
export function HistoryScreen({ screen, id }: Props) {
  const { t } = useTranslation();
  const locale = useLocale();
  const history = useStore(historyStore);
  const [series, setSeries] = useState<SeriesKey>("total");
  const [tableOpen, setTableOpen] = useState(false);
  const seriesId = useId();

  const plotted = denominations.find((d) => denomKey(d) === series);
  const title = plotted
    ? t("historyOfDenomination", { denomination: denominationLabel(plotted, locale) })
    : t("historyOfTotal");
  const points = historySeries(history, series);

  return (
    <>
      <ScreenHeader title={t("history")} onBack={() => goBack({ screen, view: "detail", id })} />

      {points.length === 0 ? (
        <p className="history__empty muted">{t("noHistory")}</p>
      ) : (
        <>
          {/* One row of controls above everything they change. */}
          <div className="history__controls">
            <label htmlFor={seriesId}>{t("series")}</label>
            <select
              id={seriesId}
              className="input"
              value={series}
              onChange={(event) => setSeries(event.target.value)}
            >
              <option value="total">{t("seriesTotal")}</option>
              {denominations.map((d) => (
                <option key={d.value} value={denomKey(d)}>
                  {denominationLabel(d, locale)}
                </option>
              ))}
            </select>
          </div>

          <figure className="history__figure card">
            <figcaption>{title}</figcaption>
            {/* A new chart for each series, so its line is drawn afresh. */}
            <HistoryChart key={series} points={points} label={title} />
          </figure>

          <button
            type="button"
            className="button"
            aria-expanded={tableOpen}
            onClick={() => setTableOpen(!tableOpen)}
          >
            <Table aria-hidden="true" />
            {tableOpen ? t("hideTable") : t("showTable")}
          </button>

          {tableOpen && (
            // Focusable so the keyboard can scroll a long table.
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
            <section className="history__table card" aria-label={title} tabIndex={0}>
              <table>
                <caption className="visually-hidden">{title}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t("date")}</th>
                    <th scope="col">{t("amount")}</th>
                  </tr>
                </thead>
                <tbody>
                  {/* Newest first: the latest count is the one people look for. */}
                  {[...points].reverse().map((point) => (
                    <tr key={point.timestamp}>
                      <td>{formatDateTime(point.timestamp, locale)}</td>
                      <td className="num">{formatMoney(point.value, locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>
      )}
    </>
  );
}
