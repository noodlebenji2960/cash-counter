import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { duration, motionAllowed } from "../state/motion";
import "./Dialog.css";

type Props = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Buttons along the bottom. */
  footer?: ReactNode;
};

/**
 * Anything shown over the page. Built on the browser's own <dialog>, which traps focus,
 * closes on Escape (and on Android's Back), and hides the page from screen readers.
 *
 * On a phone it is a whole page, as on a Windows phone: the app's name in small capitals, the
 * title large and light, and the buttons across the bottom. It swings in like a turnstile, and
 * swings out again before it really closes. On a wider screen it is a block in the middle.
 */
export function Dialog({ open, title, onClose, children, footer }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { t } = useTranslation();
  // Open, closed, or on its way out: the exit animation plays before it really closes.
  const [phase, setPhase] = useState<"open" | "leaving" | "closed">(open ? "open" : "closed");
  if (open && phase !== "open") setPhase("open");
  if (!open && phase === "open") setPhase(motionAllowed() ? "leaving" : "closed");

  // While it slides out, the sheet keeps showing what it showed last: by then its owner has
  // often already cleared the text (a confirmation whose subject is gone).
  const [kept, setKept] = useState({ title, children, footer });
  if (open && (kept.title !== title || kept.children !== children || kept.footer !== footer)) {
    setKept({ title, children, footer });
  }
  const shown = open ? { title, children, footer } : kept;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (phase === "open") {
      if (!dialog.open) dialog.showModal();
    } else if (phase === "closed") {
      if (dialog.open) dialog.close();
    } else {
      // A timer as long as the exit animation in Dialog.css, not `animationend`: it cannot
      // be missed. Close before dropping the "leaving" look, or the sheet would start its
      // entrance again for a frame.
      const timer = window.setTimeout(() => {
        dialog.close();
        setPhase("closed");
      }, duration("--dur-exit"));
      return () => window.clearTimeout(timer);
    }
  }, [phase]);

  return (
    // A click that lands on the <dialog> itself is on the dimmed page around the panel.
    // Keyboard users close with Escape or the close button, so no key handler is needed here.
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={ref}
      className={`dialog ${phase === "leaving" ? "dialog--leaving" : ""}`}
      aria-labelledby={titleId}
      // React hands these two events up to the sheets around this one as well: a question
      // asked from inside Settings must not close Settings when it is answered.
      onClose={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      // Escape (or Android's Back) asks to close: answer with the animated way out.
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {phase !== "closed" && (
        <div className="dialog__panel">
          <header className="dialog__header">
            <div className="dialog__heading">
              <p className="dialog__app caps" aria-hidden="true">
                {t("appName")}
              </p>
              <h2 id={titleId} className="dialog__title">
                {shown.title}
              </h2>
            </div>
            <button type="button" className="icon-button" aria-label={t("close")} onClick={onClose}>
              <X aria-hidden="true" />
            </button>
          </header>
          <div className="dialog__body">{shown.children}</div>
          {shown.footer && <footer className="dialog__footer">{shown.footer}</footer>}
        </div>
      )}
    </dialog>
  );
}
