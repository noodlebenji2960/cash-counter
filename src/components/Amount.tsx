import { useState, type HTMLAttributes } from "react";
import { formatMoney } from "../domain/format";
import { useLocale } from "../i18n/useLocale";
import "./Amount.css";

type Props = HTMLAttributes<HTMLSpanElement> & {
  value: number;
};

/**
 * A money amount that swells for a moment whenever it changes, so a total that moved
 * catches the eye. It always shows the true figure: nothing counts up or down.
 */
export function Amount({ value, className = "", ...rest }: Props) {
  const text = formatMoney(value, useLocale());

  // Count the changes since the amount first appeared: 0 means "not changed yet", and a new
  // number makes a new element, which replays the animation.
  const [seen, setSeen] = useState({ text, changes: 0 });
  if (seen.text !== text) setSeen({ text, changes: seen.changes + 1 });

  return (
    <span
      {...rest}
      key={seen.changes}
      className={`amount ${seen.changes > 0 ? "amount--changed" : ""} ${className}`}
    >
      {text}
    </span>
  );
}
