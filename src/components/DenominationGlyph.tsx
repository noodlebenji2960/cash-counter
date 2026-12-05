import type { Denomination } from "../domain/currency";
import { denominationFace, denominationLabel } from "../domain/format";
import { useLocale } from "../i18n/useLocale";
import "./DenominationGlyph.css";

type Props = {
  denomination: Denomination;
  /** Give it a name for screen readers; leave off where a label beside it already says it. */
  labelled?: boolean;
};

/**
 * A flat tile for a note or coin, in its real colours, with its value printed on it:
 * a wide block for a note, a square for a coin (framed in its rim's metal).
 */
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
          <rect className="glyph__edge" x="1" y="4" width="46" height="24" />
          <rect className="glyph__face" x="4" y="7" width="40" height="18" />
        </>
      ) : (
        <>
          <rect className="glyph__edge" x="9" y="1" width="30" height="30" />
          <rect className="glyph__face" x="13" y="5" width="22" height="22" />
        </>
      )}
      <text className="glyph__text" x="24" y="16" textAnchor="middle" dominantBaseline="central">
        {face}
      </text>
    </svg>
  );
}
