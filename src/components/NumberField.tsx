import { useState, type InputHTMLAttributes } from "react";
import { decimalSeparator } from "../domain/format";
import { useLocale } from "../i18n/useLocale";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  /** What the field holds: a plain number, with a point before any decimals. */
  value: string;
  onValueChange: (text: string) => void;
  /** Strips what may not be typed; runs on every keystroke and returns the same plain form. */
  sanitize: (text: string) => string;
  /** Allow decimals (shows the decimal keypad on phones). */
  decimal?: boolean;
  invalid?: boolean;
};

/**
 * A number input that never fights the typist. While it has focus it shows exactly what
 * was typed ("0." on the way to "0.50"), even though the stored value is already
 * normalised; once focus leaves it shows the stored value again.
 *
 * Decimals are written the way the app's language writes them (12,50 in Spanish), and
 * either a point or a comma may be typed. Entering a filled field selects what is in it, so
 * typing replaces the old figure instead of adding digits to it.
 */
export function NumberField({
  value,
  onValueChange,
  sanitize,
  decimal = false,
  invalid = false,
  className = "",
  placeholder,
  onFocus,
  onBlur,
  ...rest
}: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const separator = decimalSeparator(useLocale());
  const localised = (text: string | undefined) => (decimal ? text?.replace(".", separator) : text);

  return (
    <input
      {...rest}
      type="text"
      inputMode={decimal ? "decimal" : "numeric"}
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="off"
      spellCheck={false}
      className={`input input--number ${invalid ? "input--invalid" : ""} ${className}`}
      aria-invalid={invalid || undefined}
      placeholder={localised(placeholder)}
      value={localised(draft ?? value)}
      onChange={(event) => {
        const next = sanitize(event.target.value);
        setDraft(next);
        onValueChange(next);
      }}
      onFocus={(event) => {
        const field = event.currentTarget;
        // A moment later: the tap that gave focus places its caret first, and would undo it.
        window.setTimeout(() => {
          if (document.activeElement === field) field.setSelectionRange(0, field.value.length);
        }, 0);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setDraft(null);
        onBlur?.(event);
      }}
    />
  );
}
