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
import { niceTicks, type HistoryPoint } from "../domain/history";
import { useLocale } from "../i18n/useLocale";
import "./HistoryChart.css";

const HEIGHT = 280; // includes the band of date labels along the bottom
// The top margin is where the reading (tooltip) and the latest value's label sit.
const MARGIN = { top: 46, right: 16, bottom: 30 };
const TICK_FONT_PX = 11;
/** A marker on every count only while there are few enough to stay apart. */
const MAX_MARKERS = 24;
/** Markers are squares, this many pixels across; the one being read is a little larger. */
const MARKER = 8;
const ACTIVE_MARKER = 12;

type Props = {
  points: HistoryPoint[];
  /** What is plotted, for screen readers ("Total cash in all tills"). */
  label: string;
};

/**
 * One series over time: a line with a light fill, the latest value labelled, and a
 * crosshair that snaps to the nearest count on hover, touch or the arrow keys.
 */
export function HistoryChart({ points, label }: Props) {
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

  const last = points[points.length - 1];
  const first = points[0];
  if (!first || !last) return null;

  // ── Scales ──────────────────────────────────────────────────────────────────
  const yTicks = niceTicks(Math.max(...points.map((p) => p.value)));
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

  const span = last.timestamp - first.timestamp;
  const x = (timestamp: number) =>
    span === 0
      ? (plot.left + plot.right) / 2
      : plot.left + ((timestamp - first.timestamp) / span) * (plot.right - plot.left);
  const y = (value: number) => plot.bottom - (value / yMax) * (plot.bottom - plot.top);

  const coords = points.map((p) => ({ x: x(p.timestamp), y: y(p.value) }));
  const line = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`);
  const linePath = line.join(" ");
  const areaPath = `${linePath} L${x(last.timestamp).toFixed(1)},${plot.bottom} L${x(first.timestamp).toFixed(1)},${plot.bottom} Z`;

  // Date labels: evenly spaced in time, as many as fit without touching.
  const xTickCount = span === 0 ? 1 : Math.max(2, Math.floor((plot.right - plot.left) / 90));
  const xTicks = Array.from({ length: xTickCount }, (_, i) => {
    const timestamp =
      xTickCount === 1 ? first.timestamp : first.timestamp + (span * i) / (xTickCount - 1);
    return { timestamp, text: formatAxisDate(timestamp, locale, span) };
  })
    // Two ticks on the same day would print the same date twice: keep the first.
    .filter((tick, i, all) => tick.text !== all[i - 1]?.text);

  // ── Hover, touch and keyboard ───────────────────────────────────────────────
  const nearest = (clientX: number): number => {
    const bounds = wrapRef.current?.getBoundingClientRect();
    const px = clientX - (bounds?.left ?? 0);
    let best = 0;
    coords.forEach((c, i) => {
      if (Math.abs(c.x - px) < Math.abs((coords[best]?.x ?? 0) - px)) best = i;
    });
    return best;
  };

  const onPointer = (event: PointerEvent<HTMLDivElement>) => setActive(nearest(event.clientX));

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const end = points.length - 1;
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

  const activePoint = active === null ? undefined : points[active];
  const activeCoord = active === null ? undefined : coords[active];
  const reading = (point: HistoryPoint) =>
    `${formatDateTime(point.timestamp, locale)}: ${formatMoney(point.value, locale)}`;

  // The latest value is printed beside its dot, on the side the line does not come from:
  // below when the line arrives from above, and the other way round. Flipped if that
  // would leave the plot.
  const lastCoord = coords[coords.length - 1] ?? { x: 0, y: 0 };
  const previous = coords[coords.length - 2];
  let labelBelow = previous !== undefined && previous.y < lastCoord.y;
  if (labelBelow && lastCoord.y + 24 > plot.bottom) labelBelow = false;
  if (!labelBelow && lastCoord.y - 24 < 0) labelBelow = true;
  const endLabelY = labelBelow ? lastCoord.y + 22 : lastCoord.y - 12;

  return (
    <div ref={wrapRef} className="chart">
      {/* A slider over the counts: arrow keys (or a finger) pick one, and its date and
          amount are the slider's spoken value. */}
      <div
        className="chart__plot"
        tabIndex={0}
        // The plot holds the drawing, which an <input type="range"> cannot.
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
        role="slider"
        aria-label={t("chartLabel", { series: label, count: points.length })}
        aria-orientation="horizontal"
        aria-valuemin={1}
        aria-valuemax={points.length}
        aria-valuenow={(active ?? points.length - 1) + 1}
        aria-valuetext={reading(activePoint ?? last)}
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
                  : tick.timestamp === first.timestamp
                    ? "start"
                    : tick.timestamp === last.timestamp
                      ? "end"
                      : "middle"
              }
            >
              {tick.text}
            </text>
          ))}

          {/* The series */}
          {points.length > 1 && <path className="chart__area" d={areaPath} />}
          {/* pathLength makes the line "1 long" whatever its shape, so the stylesheet can
              draw it from start to end. */}
          {points.length > 1 && <path className="chart__line" d={linePath} pathLength={1} />}
          {points.length <= MAX_MARKERS &&
            coords.slice(0, -1).map((c, i) => (
              <rect
                key={points[i]?.timestamp}
                className="chart__dot"
                // Each marker appears as the line reaches it.
                style={{ "--at": i / Math.max(1, coords.length - 1) } as CSSProperties}
                x={c.x - MARKER / 2}
                y={c.y - MARKER / 2}
                width={MARKER}
                height={MARKER}
              />
            ))}
          <rect
            className="chart__dot"
            style={{ "--at": 1 } as CSSProperties}
            x={lastCoord.x - MARKER / 2}
            y={lastCoord.y - MARKER / 2}
            width={MARKER}
            height={MARKER}
          />
          {active === null && (
            <text className="chart__end-label" x={plot.right} y={endLabelY} textAnchor="end">
              {formatMoney(last.value, locale)}
            </text>
          )}

          {/* Crosshair: placed with transforms, so it glides from count to count. */}
          {activeCoord && (
            <>
              <line
                className="chart__crosshair"
                style={{ transform: `translateX(${activeCoord.x}px)` }}
                x1={0}
                x2={0}
                y1={plot.top}
                y2={plot.bottom}
              />
              <rect
                className="chart__dot chart__dot--active"
                style={{ transform: `translate(${activeCoord.x}px, ${activeCoord.y}px)` }}
                x={-ACTIVE_MARKER / 2}
                y={-ACTIVE_MARKER / 2}
                width={ACTIVE_MARKER}
                height={ACTIVE_MARKER}
              />
            </>
          )}
        </svg>

        {activePoint && activeCoord && (
          <div
            className="chart__tooltip"
            style={{ left: Math.min(Math.max(activeCoord.x, 76), width - 76) }}
          >
            <strong>{formatMoney(activePoint.value, locale)}</strong>
            <span>{formatDateTime(activePoint.timestamp, locale)}</span>
          </div>
        )}
      </div>
    </div>
  );
}
