import { ChevronUp } from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import type { Cents } from "../domain/money";
import { Amount } from "./Amount";
import "./CountLayout.css";
import { Pivot, type PivotView } from "./Pivot";

export type DockSection = {
  id: string;
  /** Short, on the tab: "Float". */
  label: string;
  /** In full, for the breakdown it opens: "Float breakdown". */
  title: string;
  amount: Cents;
  content: ReactNode;
};

type Props = {
  /** What the count comes to, kept at the top of the screen. */
  summary: ReactNode;
  /** Something to say about the count as a whole, under the summary. */
  notice?: ReactNode;
  /** What the views in the middle are, for screen readers. */
  viewsLabel: string;
  views: PivotView[];
  /** Kept at the bottom of the screen; each one unfolds upwards over the count. */
  dock: DockSection[];
};

/**
 * The screen a till or a safe is counted on, made to need as little scrolling as it can:
 * the totals stay at the top, the notes and the coins are views side by side in the middle,
 * and the breakdowns wait at the bottom until they are wanted.
 */
export function CountLayout({ summary, notice, viewsLabel, views, dock }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const id = useId();
  const section = dock.find((candidate) => candidate.id === open);
  const summaryRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  // An open breakdown fills the screen between the totals at the top and the bar at the
  // bottom. Where those are depends on how far the page has scrolled, so follow them.
  const [span, setSpan] = useState({ top: 0, bottom: 0 });
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () =>
      setSpan({
        top: Math.max(0, summaryRef.current?.getBoundingClientRect().bottom ?? 0),
        bottom: barRef.current?.getBoundingClientRect().height ?? 0,
      });
    measure();
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [open]);

  // Escape folds an open breakdown away, as it would close a sheet.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    // The fields of all the views form one set of columns: the keypad's "next" runs on from
    // the notes into the coins.
    <div className="count" data-columns>
      <div className="count__summary band" ref={summaryRef}>
        {summary}
      </div>
      {notice}
      <Pivot label={viewsLabel} views={views} />

      <div className="dock">
        {section && (
          <section
            className="dock__panel"
            id={`${id}-panel`}
            aria-label={section.title}
            style={
              {
                "--panel-top": `${span.top}px`,
                "--panel-bottom": `${span.bottom}px`,
              } as CSSProperties
            }
          >
            {section.content}
          </section>
        )}
        <div className="dock__bar" ref={barRef}>
          {dock.map((item) => (
            <button
              key={item.id}
              type="button"
              className="dock__toggle"
              aria-expanded={open === item.id}
              aria-controls={open === item.id ? `${id}-panel` : undefined}
              onClick={() => setOpen(open === item.id ? null : item.id)}
            >
              <span className="dock__label caps">
                {item.label}
                <span className="visually-hidden"> ({item.title})</span>
              </span>
              <Amount className="dock__amount" value={item.amount} />
              <ChevronUp className="dock__chevron" aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
