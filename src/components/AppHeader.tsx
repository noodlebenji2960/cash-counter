import { Settings } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ScreenType } from "../domain/types";
import "./AppHeader.css";
import { Link } from "./Link";

type Props = {
  screen: ScreenType;
  onOpenSettings: () => void;
};

const TABS: ScreenType[] = ["tills", "safe"];

/** The app's name in small capitals, then the two sections as large headings to pick from. */
export function AppHeader({ screen, onOpenSettings }: Props) {
  const { t } = useTranslation();
  return (
    <header className="top">
      <div className="top__bar">
        <h1 className="top__name">{t("appName")}</h1>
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
            to={{ screen: tab, view: "list" }}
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
