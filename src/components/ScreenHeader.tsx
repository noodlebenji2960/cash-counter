import { ArrowLeft } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Route } from "../state/route";
import { Link } from "./Link";
import "./ScreenHeader.css";
import { useScrollFade } from "./useScrollFade";

export type HeaderTab = { id: string; label: string; to: Route };

type Props = {
  title: string;
  subtitle?: string;
  onBack: () => void;
  /**
   * The screen's neighbours, to switch between in place of the title: every till, or every
   * safe. The one with the id `current` is this screen; it comes first, and the others
   * follow round in their order, as the sections of a Windows phone app do.
   */
  tabs?: { label: string; current: string; items: HeaderTab[] };
  /** Buttons on the right. */
  children?: ReactNode;
};

/** The top of every screen below the lists: back, what you are looking at, its actions. */
export function ScreenHeader({ title, subtitle, onBack, tabs, children }: Props) {
  const { t } = useTranslation();
  const nav = useRef<HTMLElement>(null);
  useScrollFade(nav);
  const current = tabs?.current;
  // Moving to another tab brings the row back to its start, where that tab now is.
  useLayoutEffect(() => {
    if (current !== undefined) nav.current?.scrollTo?.({ left: 0 });
  }, [current]);
  const at = tabs
    ? Math.max(
        0,
        tabs.items.findIndex((item) => item.id === tabs.current),
      )
    : 0;
  const ordered = tabs ? [...tabs.items.slice(at), ...tabs.items.slice(0, at)] : [];

  return (
    <header className="screen-header">
      <button type="button" className="icon-button" aria-label={t("back")} onClick={onBack}>
        <ArrowLeft aria-hidden="true" />
      </button>
      <div className="screen-header__title">
        {/* Focusable by script only: it is where focus lands on arriving at the screen. With
            tabs, the tabs say it on screen and the heading says it to screen readers. */}
        <h1 tabIndex={-1} className={tabs ? "visually-hidden" : undefined}>
          {title}
        </h1>
        {tabs && (
          <nav className="screen-header__tabs fade-row" aria-label={tabs.label} ref={nav}>
            {ordered.map((item) => (
              <Link
                key={item.id}
                className="screen-header__tab pressable"
                to={item.to}
                replace
                aria-current={item.id === tabs.current ? "page" : undefined}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        )}
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {children}
    </header>
  );
}
