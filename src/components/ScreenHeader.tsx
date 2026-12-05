import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import "./ScreenHeader.css";

type Props = {
  title: string;
  subtitle?: string;
  onBack: () => void;
  /** Buttons on the right. */
  children?: ReactNode;
};

/** The top of every screen below the lists: back, what you are looking at, its actions. */
export function ScreenHeader({ title, subtitle, onBack, children }: Props) {
  const { t } = useTranslation();
  return (
    <header className="screen-header">
      <button type="button" className="icon-button" aria-label={t("back")} onClick={onBack}>
        <ArrowLeft aria-hidden="true" />
      </button>
      <div className="screen-header__title">
        {/* Focusable by script only: it is where focus lands on arriving at the screen. */}
        <h1 tabIndex={-1}>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {children}
    </header>
  );
}
