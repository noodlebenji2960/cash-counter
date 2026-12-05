import { Banknote, Coins, StickyNote, Table } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { denomKey, denominations } from "../domain/currency";
import { denominationLabel, formatDateTime, formatMoney } from "../domain/format";
import {
  denominationLine,
  denominationsCounted,
  othersLine,
  totalLine,
  type CountPoint,
} from "../domain/history";
import type { ScreenType } from "../domain/types";
import { useLocale } from "../i18n/useLocale";
import { useStore } from "../state/persistentStore";
import { HOME, goBack } from "../state/route";
import { configStore, historyStore } from "../state/stores";
import { HistoryChart, type ChartSeries } from "./HistoryChart";
import "./HistoryScreen.css";
import { Pivot } from "./Pivot";
import { ScreenHeader } from "./ScreenHeader";

type Props = {
  /** What it opens on: all the tills (or safes), or one of them. */
  series: ScreenType;
  id?: string;
};

const coins = denominations.filter((d) => d.kind === "coin");
const notes = denominations.filter((d) => d.kind === "note");

/** "tills", "safes", or one of them: "tills:<id>". */
type Choice = ScreenType | `${ScreenType}:${string}`;

/**
 * How the cash has changed from count to count: a line for each till (or each safe), or, for
 * one of them, a line for each denomination it held.
 */
export function HistoryScreen({ series, id }: Props) {
  const { t } = useTranslation();
  const locale = useLocale();
  const history = useStore(historyStore);
  const config = useStore(configStore);
  const [choice, setChoice] = useState<Choice>(id ? `${series}:${id}` : series);
  const choiceId = useId();

  const [kind, itemId] = choice.split(":") as [ScreenType, string | undefined];
  const items = config[kind];
  const item = items.find((candidate) => candidate.id === itemId);

  let content;
  if (!item) {
    // A line for each till, or each safe, in the colour of its place in the list.
    const lines: ChartSeries[] = items.map((each, index) => ({
      key: each.id,
      label: each.name,
      colour: `item-${index % 10}`,
      points: totalLine(history[kind][each.id] ?? [], denominations),
    }));
    content = (
      <HistoryFigure
        title={t(kind === "tills" ? "historyEachTill" : "historyEachSafe")}
        lines={lines}
        legend
      />
    );
  } else {
    const points = history[kind][item.id] ?? [];
    const byDenomination = (group: typeof coins): ChartSeries[] =>
      denominationsCounted(points, group).map((d) => ({
        key: denomKey(d),
        label: denominationLabel(d, locale),
        colour: `c${d.cents}`,
        points: denominationLine(points, d),
      }));
    const views = [
      {
        id: "coins",
        label: t("viewCoins"),
        icon: Coins,
        content: (
          <HistoryFigure
            title={t("historyCoinsIn", { name: item.name })}
            lines={byDenomination(coins)}
          />
        ),
      },
      {
        id: "notes",
        label: t("viewNotes"),
        icon: Banknote,
        content: (
          <HistoryFigure
            title={t("historyNotesIn", { name: item.name })}
            lines={byDenomination(notes)}
          />
        ),
      },
    ];
    if (kind === "safes") {
      views.push({
        id: "other",
        label: t("viewOther"),
        icon: StickyNote,
        content: (
          <HistoryFigure
            title={t("historyOthersIn", { name: item.name })}
            lines={othersLines(points, t("viewOther"))}
          />
        ),
      });
    }
    content = <Pivot label={item.name} views={views} />;
  }

  return (
    <>
      <ScreenHeader title={t("history")} onBack={() => goBack(HOME)} />

      {/* One row of controls above everything they change. */}
      <div className="history__controls">
        <label className="caps" htmlFor={choiceId}>
          {t("series")}
        </label>
        <select
          id={choiceId}
          className="input"
          value={choice}
          onChange={(event) => setChoice(event.target.value as Choice)}
        >
          <optgroup label={t("tills")}>
            <option value="tills">{t("seriesTills")}</option>
            {config.tills.map((till) => (
              <option key={till.id} value={`tills:${till.id}`}>
                {till.name}
              </option>
            ))}
          </optgroup>
          <optgroup label={t("safes")}>
            <option value="safes">{t("seriesSafes")}</option>
            {config.safes.map((safe) => (
              <option key={safe.id} value={`safes:${safe.id}`}>
                {safe.name}
              </option>
            ))}
          </optgroup>
        </select>
      </div>

      {/* A new view for each choice, so its lines are drawn afresh. */}
      <div key={choice}>{content}</div>

      <p className="history__local muted">{t("historyLocal")}</p>
    </>
  );
}

const othersLines = (points: CountPoint[], label: string): ChartSeries[] =>
  points.some((point) => point.others > 0)
    ? [{ key: "others", label, colour: "others", points: othersLine(points) }]
    : [];

/** One chart with its title, and the same figures as a table on request. */
function HistoryFigure({
  title,
  lines,
  legend = false,
}: {
  title: string;
  lines: ChartSeries[];
  /** Name the lines even when there is one: which till it is matters. */
  legend?: boolean;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const [tableOpen, setTableOpen] = useState(false);
  const shown = lines.filter((line) => line.points.length > 0);

  if (shown.length === 0) {
    return <p className="history__empty muted">{t("noHistory")}</p>;
  }

  // Newest first: the latest count is the one people look for.
  const times = [...new Set(shown.flatMap((line) => line.points.map((p) => p.timestamp)))].sort(
    (a, b) => b - a,
  );

  return (
    <>
      <figure className="history__figure card">
        <figcaption>{title}</figcaption>
        <HistoryChart series={shown} label={title} legend={legend} />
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
        // Focusable so the keyboard can scroll a long or wide table.
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        <section className="history__table card" aria-label={title} tabIndex={0}>
          <table>
            <caption className="visually-hidden">{title}</caption>
            <thead>
              <tr>
                <th className="caps" scope="col">
                  {t("date")}
                </th>
                {shown.map((line) => (
                  <th className="caps" scope="col" key={line.key}>
                    {shown.length === 1 ? t("amount") : line.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {times.map((time) => (
                <tr key={time}>
                  <td>{formatDateTime(time, locale)}</td>
                  {shown.map((line) => {
                    const point = line.points.find((p) => p.timestamp === time);
                    return (
                      <td className="num selectable" key={line.key}>
                        {point ? formatMoney(point.value, locale) : "–"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
