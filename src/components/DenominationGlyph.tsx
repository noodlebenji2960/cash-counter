import type { Denomination } from "../domain/currency";
import { denominationFace, denominationLabel } from "../domain/format";
import "./DenominationGlyph.css";
import { useLocale } from "../i18n/useLocale";

type Props = {
  denomination: Denomination;
  /** Give it a name for screen readers; leave off where a label beside it already says it. */
  labelled?: boolean;
};

/** A small drawing of a note or coin, in its real colours, with its value printed on it. */
export function DenominationGlyph({ denomination, labelled = false }: Props) {
  const locale = useLocale();
  const face = denominationFace(denomination, locale);
  const name = labelled
    ? { role: "img", "aria-label": denominationLabel(denomination, locale) }
    : { "aria-hidden": true };

  return (
    <svg className="glyph" data-tone={denomination.tone} viewBox="0 0 48 32" {...name}>
      {denomination.kind === "note" ? (
        <>
          <rect className="glyph__edge" x="1" y="5" width="46" height="22" rx="3" />
          <rect className="glyph__face" x="3.5" y="7.5" width="41" height="17" rx="1.5" />
        </>
      ) : (
        <>
          <circle className="glyph__edge" cx="24" cy="16" r="15" />
          <circle className="glyph__face" cx="24" cy="16" r="10.5" />
        </>
      )}
      <text className="glyph__text" x="24" y="16" textAnchor="middle" dominantBaseline="central">
        {face}
      </text>
    </svg>
  );
}
