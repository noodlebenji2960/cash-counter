import type { ReactNode } from "react";
import "./Switch.css";

type Props = {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  icon?: ReactNode;
};

/** An on/off setting: the whole row is the touch target. */
export function Switch({ label, checked, onChange, icon }: Props) {
  return (
    <label className="switch pressable">
      {icon}
      <span className="switch__label">{label}</span>
      <input
        type="checkbox"
        role="switch"
        aria-checked={checked}
        className="switch__input"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}
