import { denomKey, type Denomination } from "../domain/currency";
import { denominationLabel } from "../domain/format";
import { useLocale } from "../i18n/useLocale";
import "./DenominationGlyph.css";

// One picture per denomination, named after its value in cents (src/assets/denominations).
const pictures = import.meta.glob<string>("../assets/denominations/*.webp", {
  eager: true,
  import: "default",
});
const pictureOf = (d: Denomination): string | undefined =>
  pictures[`../assets/denominations/${denomKey(d)}.webp`];

type Props = {
  denomination: Denomination;
  /** Give it a name for screen readers; leave off where a label beside it already says it. */
  labelled?: boolean;
};

/** The note or coin itself: a detail of the note, or the coin's face. */
export function DenominationGlyph({ denomination, labelled = false }: Props) {
  const locale = useLocale();
  return (
    <img
      className={`glyph glyph--${denomination.kind}`}
      src={pictureOf(denomination)}
      alt={labelled ? denominationLabel(denomination, locale) : ""}
      width={24}
      height={24}
      draggable={false}
      decoding="async"
    />
  );
}
