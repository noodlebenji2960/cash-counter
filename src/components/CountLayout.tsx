import { ChevronUp, TriangleAlert } from "lucide-react";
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
  /** What it opens. */
  content: ReactNode;
  /** For tests, on its amount. */
  testId?: string;
  /** Something to look at in it, such as a float still short: a warning sign beside its name,
      and these words for screen readers. */
  alert?: string;
};

type Props = {
  /** Something to say about the count as a whole, above the views. */
  notice?: ReactNode;
  /** What the views in the middle are, for screen readers. */
  viewsLabel: string;
  views: PivotView[];
  /** What the whole count comes to, on a band of its own just above the dock. */
  total: { label: string; amount: Cents; testId: string };
  /** A button at the end of the total's band, such as "more options". */
  totalAction?: ReactNode;
  /** Kept at the bottom of the screen: breakdowns that unfold upwards. */
  dock: DockItem[];
};

/**
 * The screen a till or a safe is counted on, made to need as little scrolling as it can:
 * the notes and the coins are views side by side, and the totals and breakdowns wait at the
 * bottom of the screen, under the header that stays at the top.
 */
export function CountLayout({ notice, viewsLabel, views, total, totalAction, dock }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const id = useId();
  const section = dock.find((candidate) => candidate.id === open);
  const rootRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  // An open breakdown fills the screen between the header at the top and the total and the
  // buttons at the bottom. Where the header ends depends on how far the page has scrolled, so follow it.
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

  // How tall the total and the buttons really are (fonts and languages differ): the count
  // ends just above them, and the browser's own scrolling stops clear of them.
  useLayoutEffect(() => {
    const foot = barRef.current;
    if (!foot) return;
    const root = document.documentElement;
    const update = () =>
      root.style.setProperty("--dock", `${foot.getBoundingClientRect().height}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(foot);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--dock");
    };
  }, []);

  // A phone's keyboard takes a large bite out of the screen. While it is up, only the total
  // stays at the foot, just above the keys; the breakdown buttons come back with the screen.
  // (Measured as the visible height at the page's own zoom, so pinching in does not count.)
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    let width = window.innerWidth;
    let tallest = 0;
    const check = () => {
      if (window.innerWidth !== width) {
        // Turned on its side: start again.
        width = window.innerWidth;
        tallest = 0;
      }
      const height = view.height * view.scale;
      tallest = Math.max(tallest, height);
      setKeyboard(height < tallest * 0.8);
    };
    check();
    view.addEventListener("resize", check);
    return () => view.removeEventListener("resize", check);
  }, []);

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
    // the coins into the notes.
    <div className="count" data-columns data-keyboard={keyboard || undefined} ref={rootRef}>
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
        <div className="dock__foot" ref={barRef}>
          <div className="dock__total band">
            <span className="dock__total-label">{total.label}</span>
            <Amount
              className="dock__total-amount"
              value={total.amount}
              data-testid={total.testId}
            />
            {totalAction}
          </div>
          <div className="dock__bar">
            {dock.map((item) => (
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
                  {item.alert && <TriangleAlert className="dock__alert" aria-hidden="true" />}
                  {item.title && <span className="visually-hidden"> ({item.title})</span>}
                  {item.alert && <span className="visually-hidden">: {item.alert}</span>}
                </span>
                {item.amount !== undefined && (
                  <Amount className="dock__amount" value={item.amount} data-testid={item.testId} />
                )}
                <ChevronUp className="dock__chevron" aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
