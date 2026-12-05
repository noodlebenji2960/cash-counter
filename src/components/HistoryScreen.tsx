import { Table } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { denomKey, denominations } from "../domain/currency";
import { denominationLabel, formatDateTime, formatMoney } from "../domain/format";
import { historySeries, type Series } from "../domain/history";
import type { ScreenType } from "../domain/types";
import { useLocale } from "../i18n/useLocale";
import { useStore } from "../state/persistentStore";
import { HOME, goBack } from "../state/route";
import { historyStore } from "../state/stores";
import { HistoryChart } from "./HistoryChart";
import "./HistoryScreen.css";
import { ScreenHeader } from "./ScreenHeader";

type Props = {
  /** What it opens on: the tills, or the safes when it was reached from one. */
  series: ScreenType;
};

/** How the cash in the tills, or in the safes, has changed from count to count. */
export function HistoryScreen({ series: opensOn }: Props) {
  const { t } = useTranslation();
  const locale = useLocale();
  const history = useStore(historyStore);
  const [series, setSeries] = useState<Series>(opensOn);
  const [tableOpen, setTableOpen] = useState(false);
  const seriesId = useId();

  const denomination = denominations.find((d) => denomKey(d) === series);
  const title = denomination
    ? t("historyOfDenomination", { denomination: denominationLabel(denomination, locale) })
    : t(series === "safes" ? "historyOfSafes" : "historyOfTotal");
  const points = historySeries(history, series, denominations);
  const nothingAtAll = history.tills.length === 0 && history.safes.length === 0;

  return (
    <>
      <ScreenHeader title={t("history")} onBack={() => goBack(HOME)} />

      {/* One row of controls above everything they change. */}
      {!nothingAtAll && (
        <div className="history__controls">
          <label className="caps" htmlFor={seriesId}>
            {t("series")}
          </label>
          <select
            id={seriesId}
            className="input"
            value={series}
            onChange={(event) => setSeries(event.target.value)}
          >
            <option value="tills">{t("seriesTills")}</option>
            <option value="safes">{t("seriesSafes")}</option>
            <optgroup label={t("seriesByDenomination")}>
              {denominations.map((d) => (
                <option key={d.cents} value={denomKey(d)}>
                  {denominationLabel(d, locale)}
                </option>
              ))}
            </optgroup>
          </select>
        </div>
      )}

      {points.length === 0 ? (
        <p className="history__empty muted">{t("noHistory")}</p>
      ) : (
        <>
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
                    <th className="caps" scope="col">
                      {t("date")}
                    </th>
                    <th className="caps" scope="col">
                      {t("amount")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {/* Newest first: the latest count is the one people look for. */}
                  {[...points].reverse().map((point) => (
                    <tr key={point.timestamp}>
                      <td>{formatDateTime(point.timestamp, locale)}</td>
                      <td className="num selectable">{formatMoney(point.value, locale)}</td>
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
