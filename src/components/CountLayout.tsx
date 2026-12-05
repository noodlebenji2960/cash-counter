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

export type DockItem = {
  id: string;
  /** Short, on the bar: "Float". */
  label: string;
  /** In full, for the breakdown it opens: "Float breakdown". */
  title?: string;
  amount?: Cents;
  /** What it opens. Without it, the item is a figure to read rather than a button. */
  content?: ReactNode;
  /** The figure the whole count comes to: wider, and on the accent. */
  main?: boolean;
  /** For tests, on its amount. */
  testId?: string;
};

type Props = {
  /** Something to say about the count as a whole, above the views. */
  notice?: ReactNode;
  /** What the views in the middle are, for screen readers. */
  viewsLabel: string;
  views: PivotView[];
  /** Kept at the bottom of the screen: figures, and breakdowns that unfold upwards. */
  dock: DockItem[];
};

/**
 * The screen a till or a safe is counted on, made to need as little scrolling as it can:
 * the notes and the coins are views side by side, and the totals and breakdowns wait at the
 * bottom of the screen, under the header that stays at the top.
 */
export function CountLayout({ notice, viewsLabel, views, dock }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const id = useId();
  const section = dock.find((candidate) => candidate.id === open && candidate.content);
  const rootRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  // An open breakdown fills the screen between the header at the top and the bar at the
  // bottom. Where the header ends depends on how far the page has scrolled, so follow it.
  const [span, setSpan] = useState({ top: 0, bottom: 0 });
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      // The screen's own header, just above this count.
      const header = rootRef.current?.parentElement?.querySelector(".screen-header");
      setSpan({
        top: Math.max(0, header?.getBoundingClientRect().bottom ?? 0),
        bottom: barRef.current?.getBoundingClientRect().height ?? 0,
      });
    };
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

  const columns = dock.map((item) => (item.main ? "minmax(0, 1.3fr)" : "minmax(0, 1fr)"));

  return (
    // The fields of all the views form one set of columns: the keypad's "next" runs on from
    // the coins into the notes.
    <div className="count" data-columns ref={rootRef}>
      {notice}
      <Pivot label={viewsLabel} views={views} />

      <div className="dock">
        {section && (
          <section
            className="dock__panel"
            id={`${id}-panel`}
            aria-label={section.title ?? section.label}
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
        <div className="dock__bar" ref={barRef} style={{ gridTemplateColumns: columns.join(" ") }}>
          {dock.map((item) =>
            item.content ? (
              <button
                key={item.id}
                type="button"
                className="dock__item dock__toggle"
                aria-expanded={open === item.id}
                aria-controls={open === item.id ? `${id}-panel` : undefined}
                onClick={() => setOpen(open === item.id ? null : item.id)}
              >
                <span className="dock__label caps">
                  {item.label}
                  {item.title && <span className="visually-hidden"> ({item.title})</span>}
                </span>
                {item.amount !== undefined && (
                  <Amount className="dock__amount" value={item.amount} data-testid={item.testId} />
                )}
                <ChevronUp className="dock__chevron" aria-hidden="true" />
              </button>
            ) : (
              <dl key={item.id} className={`dock__item ${item.main ? "dock__main band" : ""}`}>
                <dt className="dock__label caps">{item.label}</dt>
                <dd>
                  <Amount
                    className="dock__amount"
                    value={item.amount ?? 0}
                    data-testid={item.testId}
                  />
                </dd>
              </dl>
            ),
          )}
        </div>
      </div>
    </div>
  );
}
