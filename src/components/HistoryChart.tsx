import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { useTranslation } from "react-i18next";
import { formatAxisDate, formatAxisMoney, formatDateTime, formatMoney } from "../domain/format";
import { niceTicks, valueAt, type ChartPoint } from "../domain/history";
import { useLocale } from "../i18n/useLocale";
import { Amount } from "./Amount";
import "./HistoryChart.css";

const HEIGHT = 260; // includes the band of date labels along the bottom
// The top margin is where the reading (tooltip) and the latest value's label sit.
const MARGIN = { top: 46, right: 16, bottom: 30 };
const TICK_FONT_PX = 11;
/** A marker on every count only while there are few enough to stay apart. */
const MAX_MARKERS = 24;
/** Markers are squares, this many pixels across; the one being read is a little larger. */
const MARKER = 8;
const ACTIVE_MARKER = 12;

export type ChartSeries = {
  key: string;
  label: string;
  /** Which colour it is drawn in: a class in HistoryChart.css, fixed for each till or coin. */
  colour: string;
  points: ChartPoint[];
};

type Props = {
  series: ChartSeries[];
  /** What is plotted, for screen readers ("Total cash in each till"). */
  label: string;
  /** Name the lines under the chart even when there is only one. */
  legend?: boolean;
};

/**
 * Lines over time, one per series: a till, a safe, or a denomination. A crosshair snaps to
 * the nearest count on hover, touch or the arrow keys and reads every line at that moment.
 * With more than one line, a legend says which is which and where each one ended.
 */
export function HistoryChart({ series, label, legend = false }: Props) {
  const { t } = useTranslation();
  const locale = useLocale();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  const [active, setActive] = useState<number | null>(null);

  // The chart is drawn in real pixels so its text never scales: follow the container.
  // Measured before the first paint, or a narrow phone would show one frame too wide.
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const update = () => setWidth(Math.max(240, Math.floor(wrap.clientWidth)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  const lines = series.filter((line) => line.points.length > 0);
  // Every moment at which something was counted, in order: the crosshair steps through them.
  const times = [...new Set(lines.flatMap((line) => line.points.map((p) => p.timestamp)))].sort(
    (a, b) => a - b,
  );
  const first = times[0];
  const last = times[times.length - 1];
  if (first === undefined || last === undefined) return null;
  const single = lines.length === 1 ? lines[0] : undefined;

  // ── Scales ──────────────────────────────────────────────────────────────────
  const yTicks = niceTicks(Math.max(...lines.flatMap((line) => line.points.map((p) => p.value))));
  const yMax = yTicks[yTicks.length - 1] ?? 1;
  const yLabels = yTicks.map((tick) => formatAxisMoney(tick, locale, yMax));
  // Room for the widest amount on the left; digits are about 0.62em wide.
  const left = Math.ceil(Math.max(...yLabels.map((s) => s.length)) * TICK_FONT_PX * 0.62) + 10;
  const plot = {
    left,
    right: width - MARGIN.right,
    top: MARGIN.top,
    bottom: HEIGHT - MARGIN.bottom,
  };

  const span = last - first;
  const x = (timestamp: number) =>
    span === 0
      ? (plot.left + plot.right) / 2
      : plot.left + ((timestamp - first) / span) * (plot.right - plot.left);
  const y = (value: number) => plot.bottom - (value / yMax) * (plot.bottom - plot.top);
  const path = (points: ChartPoint[]) =>
    points
      .map((p, i) => `${i === 0 ? "M" : "L"}${x(p.timestamp).toFixed(1)},${y(p.value).toFixed(1)}`)
      .join(" ");
  const markers = lines.reduce((sum, line) => sum + line.points.length, 0) <= MAX_MARKERS;

  // Date labels: evenly spaced in time, as many as fit without touching.
  const xTickCount = span === 0 ? 1 : Math.max(2, Math.floor((plot.right - plot.left) / 90));
  const xTicks = Array.from({ length: xTickCount }, (_, i) => {
    const timestamp = xTickCount === 1 ? first : first + (span * i) / (xTickCount - 1);
    return { timestamp, text: formatAxisDate(timestamp, locale, span) };
  })
    // Two ticks on the same day would print the same date twice: keep the first.
    .filter((tick, i, all) => tick.text !== all[i - 1]?.text);

  // ── Hover, touch and keyboard ───────────────────────────────────────────────
  const nearest = (clientX: number): number => {
    const bounds = wrapRef.current?.getBoundingClientRect();
    const px = clientX - (bounds?.left ?? 0);
    let best = 0;
    times.forEach((time, i) => {
      if (Math.abs(x(time) - px) < Math.abs(x(times[best] ?? first) - px)) best = i;
    });
    return best;
  };

  const onPointer = (event: PointerEvent<HTMLDivElement>) => setActive(nearest(event.clientX));

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const end = times.length - 1;
    const from = active ?? end;
    const next: Record<string, number | null> = {
      ArrowLeft: Math.max(0, from - 1),
      ArrowRight: Math.min(end, from + 1),
      Home: 0,
      End: end,
      Escape: null,
    };
    if (!(event.key in next)) return;
    event.preventDefault();
    setActive(next[event.key] ?? null);
  };

  const reading = active ?? times.length - 1;
  const readingTime = times[reading] ?? last;
  // What each line said at that moment: its last count at or before it.
  const readings = lines.flatMap((line) => {
    const value = valueAt(line.points, readingTime);
    return value === undefined ? [] : [{ line, value }];
  });
  const spoken = `${formatDateTime(readingTime, locale)}: ${readings
    .map(({ line, value }) => `${line.label} ${formatMoney(value, locale)}`)
    .join("; ")}`;

  // A single line's latest value is printed beside its end, on the side the line does not
  // come from: below when the line arrives from above (unless that would run into the
  // dates), and above otherwise.
  const end = single?.points[single.points.length - 1];
  const before = single?.points[single.points.length - 2];
  const endY = end ? y(end.value) : 0;
  const labelBelow = before !== undefined && y(before.value) < endY && endY + 24 <= plot.bottom;

  return (
    <div className="chart">
      <div ref={wrapRef} className="chart__wrap">
        {/* A slider over the counts: arrow keys (or a finger) pick one, and its date and
            amounts are the slider's spoken value. */}
        <div
          className="chart__plot"
          tabIndex={0}
          // The plot holds the drawing, which an <input type="range"> cannot.
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
          role="slider"
          aria-label={t("chartLabel", { series: label, count: times.length })}
          aria-orientation="horizontal"
          aria-valuemin={1}
          aria-valuemax={times.length}
          aria-valuenow={reading + 1}
          aria-valuetext={spoken}
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={(event) => {
            // A finger lifting keeps its reading on screen; a mouse leaving clears it.
            if (event.pointerType === "mouse") setActive(null);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
        >
          <svg width={width} height={HEIGHT} aria-hidden="true">
            {/* Grid and amounts */}
            {yTicks.map((tick, i) => (
              <g key={tick}>
                <line
                  className={tick === 0 ? "chart__axis" : "chart__grid"}
                  x1={plot.left}
                  x2={plot.right}
                  y1={y(tick)}
                  y2={y(tick)}
                />
                <text
                  className="chart__tick"
                  x={plot.left - 8}
                  y={y(tick)}
                  textAnchor="end"
                  dy="0.32em"
                >
                  {yLabels[i]}
                </text>
              </g>
            ))}

            {/* Dates */}
            {xTicks.map((tick) => (
              <text
                key={tick.timestamp}
                className="chart__tick"
                x={x(tick.timestamp)}
                y={plot.bottom + 18}
                // The first and last labels grow inwards so neither is cut off at the edge.
                textAnchor={
                  span === 0
                    ? "middle"
                    : tick.timestamp === first
                      ? "start"
                      : tick.timestamp === last
                        ? "end"
                        : "middle"
                }
              >
                {tick.text}
              </text>
            ))}

            {/* The lines, each in its own colour; a single line also gets a light fill. */}
            {lines.map((line) => (
              <g key={line.key} className={`series series--${line.colour}`}>
                {single && line.points.length > 1 && (
                  <path
                    className="chart__area"
                    d={`${path(line.points)} L${x(last).toFixed(1)},${plot.bottom} L${x(line.points[0]!.timestamp).toFixed(1)},${plot.bottom} Z`}
                  />
                )}
                {line.points.length > 1 && (
                  // pathLength makes the line "1 long" whatever its shape, so the stylesheet
                  // can draw it from start to end.
                  <path className="chart__line" d={path(line.points)} pathLength={1} />
                )}
                {(markers || line.points.length === 1 ? line.points : line.points.slice(-1)).map(
                  (point) => (
                    <rect
                      key={point.timestamp}
                      className="chart__dot"
                      // Each marker appears as the line reaches it.
                      style={
                        {
                          "--at": span === 0 ? 1 : (point.timestamp - first) / span,
                        } as CSSProperties
                      }
                      x={x(point.timestamp) - MARKER / 2}
                      y={y(point.value) - MARKER / 2}
                      width={MARKER}
                      height={MARKER}
                    />
                  ),
                )}
              </g>
            ))}

            {single && end && active === null && (
              <text
                className="chart__end-label"
                x={plot.right}
                y={labelBelow ? endY + 22 : endY - 12}
                textAnchor="end"
              >
                {formatMoney(end.value, locale)}
              </text>
            )}

            {/* Crosshair: placed with transforms, so it glides from count to count. */}
            {active !== null && (
              <>
                <line
                  className="chart__crosshair"
                  style={{ transform: `translateX(${x(readingTime)}px)` }}
                  x1={0}
                  x2={0}
                  y1={plot.top}
                  y2={plot.bottom}
                />
                {readings.map(({ line, value }) => (
                  <rect
                    key={line.key}
                    className={`chart__dot chart__dot--active series--${line.colour}`}
                    style={{ transform: `translate(${x(readingTime)}px, ${y(value)}px)` }}
                    x={-ACTIVE_MARKER / 2}
                    y={-ACTIVE_MARKER / 2}
                    width={ACTIVE_MARKER}
                    height={ACTIVE_MARKER}
                  />
                ))}
              </>
            )}
          </svg>

          {active !== null && (
            <div
              className="chart__tooltip"
              style={{ left: Math.min(Math.max(x(readingTime), 90), width - 90) }}
            >
              <span>{formatDateTime(readingTime, locale)}</span>
              {readings.map(({ line, value }) => (
                <span key={line.key} className={`chart__reading series--${line.colour}`}>
                  {!single && <span className="chart__swatch" aria-hidden="true" />}
                  {!single && <span className="chart__name">{line.label}</span>}
                  <strong>{formatMoney(value, locale)}</strong>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Which line is which, and where each one ended. */}
      {(!single || legend) && (
        <ul className="chart__legend">
          {lines.map((line) => (
            <li key={line.key} className={`series--${line.colour}`}>
              <span className="chart__swatch" aria-hidden="true" />
              <span className="chart__name">{line.label}</span>
              <Amount className="num" value={line.points[line.points.length - 1]!.value} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
