import { useTranslation } from "react-i18next";
import { currencySymbol } from "../domain/format";
import { fieldAmount, moneyOnly, parseCents, type Cents } from "../domain/money";
import { useLocale } from "../i18n/useLocale";
import { Dialog } from "./Dialog";
import { NumberField } from "./NumberField";

type Props = {
  open: boolean;
  tillName: string;
  float: Cents;
  onChange: (cents: Cents) => void;
  onClose: () => void;
};

/** Changing what a till keeps as its float, from the figure at the top of its screen. */
export function FloatDialog({ open, tillName, float, onChange, onClose }: Props) {
  const { t } = useTranslation();
  const locale = useLocale();
  return (
    <Dialog
      open={open}
      title={t("float")}
      onClose={onClose}
      footer={
        <button type="button" className="button button--primary" onClick={onClose}>
          {t("done")}
        </button>
      }
    >
      <label className="field">
        <span>{t("floatOf", { name: tillName, symbol: currencySymbol(locale) })}</span>
        <NumberField
          decimal
          value={fieldAmount(float)}
          sanitize={moneyOnly}
          onValueChange={(text) => onChange(parseCents(text))}
          maxLength={8}
          enterKeyHint="done"
          // The sheet opens to change this one figure.
          // oxlint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              onClose();
            }
          }}
        />
      </label>
      <p className="muted">{t("floatHelp")}</p>
    </Dialog>
  );
}
