import { useState, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: string;
  onValueChange: (text: string) => void;
  /** Strips what may not be typed; runs on every keystroke. */
  sanitize: (text: string) => string;
  /** Allow a decimal point (shows the decimal keypad on phones). */
  decimal?: boolean;
  invalid?: boolean;
};

/**
 * A number input that never fights the typist. While it has focus it shows exactly what
 * was typed ("0." on the way to "0.50"), even though the stored value is already
 * normalised; once focus leaves it shows the stored value again.
 */
export function NumberField({
  value,
  onValueChange,
  sanitize,
  decimal = false,
  invalid = false,
  className = "",
  onBlur,
  ...rest
}: Props) {
  const [draft, setDraft] = useState<string | null>(null);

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
      value={draft ?? value}
      onChange={(event) => {
        const next = sanitize(event.target.value);
        setDraft(next);
        onValueChange(next);
      }}
      onBlur={(event) => {
        setDraft(null);
        onBlur?.(event);
      }}
    />
  );
}
