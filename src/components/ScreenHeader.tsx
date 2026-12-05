import { ArrowLeft } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Route } from "../state/route";
import { Link } from "./Link";
import "./ScreenHeader.css";

export type HeaderTab = { id: string; label: string; to: Route };

type Props = {
  title: string;
  subtitle?: string;
  onBack: () => void;
  /**
   * The screen's neighbours, to switch between in place of the title: every till, or every
   * safe. The one with the id `current` is this screen.
   */
  tabs?: { label: string; current: string; items: HeaderTab[] };
  /** Buttons on the right. */
  children?: ReactNode;
};

/** The top of every screen below the lists: back, what you are looking at, its actions. */
export function ScreenHeader({ title, subtitle, onBack, tabs, children }: Props) {
  const { t } = useTranslation();
  const nav = useRef<HTMLElement>(null);
  const current = tabs?.current;
  // The tab of this screen is always in view, however many there are before it.
  useLayoutEffect(() => {
    if (current === undefined) return;
    nav.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [current]);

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
          <nav className="screen-header__tabs" aria-label={tabs.label} ref={nav}>
            {tabs.items.map((item) => (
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
