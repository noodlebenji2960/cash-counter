import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { motionAllowed } from "../state/motion";
import "./Pivot.css";

export type PivotView = { id: string; label: string; content: ReactNode };

type Props = {
  /** What the views are, for screen readers. */
  label: string;
  views: PivotView[];
  /** The names under the views instead of over them, by the thumb. */
  tabsBelow?: boolean;
};

/**
 * Views side by side, one screen wide each, with their names across the top in large light
 * type: the one showing in full ink, the others faded. A swipe moves between them, and so
 * does a tap on a name. Every view stays in the page, so moving down a column of fields
 * carries on into the next view by itself.
 */
export function Pivot({ label, views, tabsBelow = false }: Props) {
  const [active, setActive] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const panels = useRef<(HTMLElement | null)[]>([]);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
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
    <div className="pivot__tabs" role="tablist" aria-label={label}>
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
          {view.label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="pivot" data-tabs-below={tabsBelow || undefined}>
      {!tabsBelow && names}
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
      {tabsBelow && names}
    </div>
  );
}
