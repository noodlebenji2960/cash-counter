import type { LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { motionAllowed } from "../state/motion";
import "./Pivot.css";
import { useScrollFade } from "./useScrollFade";

export type PivotView = {
  id: string;
  label: string;
  /** A picture beside the name, as coins or notes. */
  icon?: LucideIcon;
  content: ReactNode;
};

type Props = {
  /** What the views are, for screen readers. */
  label: string;
  views: PivotView[];
};

/**
 * Views side by side, one screen wide each, with their names across the top in large light
 * type: the one showing in full ink, the others faded. A swipe moves between them, and so
 * does a tap on a name. Every view stays in the page, so moving down a column of fields
 * carries on into the next view by itself.
 */
export function Pivot({ label, views }: Props) {
  const [active, setActive] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const panels = useRef<(HTMLElement | null)[]>([]);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const nameRow = useRef<HTMLDivElement>(null);
  useScrollFade(nameRow);
  const id = useId();

  const show = (index: number) => {
    setActive(index);
    strip.current?.scrollTo?.({
      left: panels.current[index]?.offsetLeft ?? 0,
      behavior: motionAllowed() ? "smooth" : "auto",
    });
  };

  // A swipe, or a field in another view taking focus, scrolls the strip: follow it to the
  // view nearest to where it has come to rest.
  const onScroll = () => {
    const left = strip.current?.scrollLeft ?? 0;
    let nearest = 0;
    panels.current.forEach((panel, index) => {
      const best = panels.current[nearest];
      if (panel && best && Math.abs(panel.offsetLeft - left) < Math.abs(best.offsetLeft - left)) {
        nearest = index;
      }
    });
    if (nearest !== active) setActive(nearest);
  };

  // The names are cut off at the screen's edge when they do not all fit, as on a Windows
  // phone: the row slides along so the one showing is always seen in full.
  useEffect(() => {
    const tab = tabs.current[active];
    const row = tab?.parentElement;
    if (!tab || !row) return;
    const shown = row.getBoundingClientRect();
    const name = tab.getBoundingClientRect();
    const by =
      name.right > shown.right
        ? name.right - shown.right
        : name.left < shown.left
          ? name.left - shown.left
          : 0;
    if (by !== 0) row.scrollBy?.({ left: by, behavior: motionAllowed() ? "smooth" : "auto" });
  }, [active]);

  // Left and right move between the names, as in any row of tabs.
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const next = (active + step + views.length) % views.length;
    show(next);
    tabs.current[next]?.focus();
  };

  const names = (
    <div className="pivot__tabs fade-row" role="tablist" aria-label={label} ref={nameRow}>
      {views.map((view, index) => (
        <button
          key={view.id}
          ref={(element) => {
            tabs.current[index] = element;
          }}
          type="button"
          role="tab"
          id={`${id}-tab-${view.id}`}
          className="pivot__tab"
          aria-selected={index === active}
          aria-controls={`${id}-view-${view.id}`}
          tabIndex={index === active ? 0 : -1}
          onClick={() => show(index)}
          onKeyDown={onKeyDown}
        >
          {view.icon && <view.icon className="pivot__icon" aria-hidden="true" />}
          {view.label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="pivot">
      {names}
      <div className="pivot__strip" ref={strip} onScroll={onScroll}>
        {views.map((view, index) => (
          <section
            key={view.id}
            ref={(element) => {
              panels.current[index] = element;
            }}
            id={`${id}-view-${view.id}`}
            className="pivot__view"
            role="tabpanel"
            aria-labelledby={`${id}-tab-${view.id}`}
            data-active={index === active || undefined}
          >
            {view.content}
          </section>
        ))}
      </div>
    </div>
  );
}
