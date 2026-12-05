import { ChartLine, Settings } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ScreenType } from "../domain/types";
import "./AppHeader.css";
import { Link } from "./Link";

type Props = {
  screen: ScreenType;
  onOpenSettings: () => void;
};

const TABS: ScreenType[] = ["tills", "safes"];

/** The app's name in small capitals, then the two sections as large headings to pick from. */
export function AppHeader({ screen, onOpenSettings }: Props) {
  const { t } = useTranslation();
  return (
    <header className="top">
      <div className="top__bar">
        {/* Focusable by script only: it is where focus lands on coming back to a list. */}
        <h1 className="top__name caps" tabIndex={-1}>
          {t("appName")}
        </h1>
        <Link
          className="icon-button pressable"
          to={{ view: "history", series: screen }}
          aria-label={t("history")}
        >
          <ChartLine aria-hidden="true" />
        </Link>
        <button
          type="button"
          className="icon-button"
          aria-label={t("settings")}
          onClick={onOpenSettings}
        >
          <Settings aria-hidden="true" />
        </button>
      </div>
      <nav className="top__tabs" aria-label={t("appName")}>
        {TABS.map((tab) => (
          <Link
            key={tab}
            className="top__tab pressable"
            to={{ view: "list", screen: tab }}
            replace
            aria-current={tab === screen ? "page" : undefined}
          >
            {t(tab)}
          </Link>
        ))}
      </nav>
    </header>
  );
}
