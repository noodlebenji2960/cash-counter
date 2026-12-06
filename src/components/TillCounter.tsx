import { Banknote, Coins, TriangleAlert } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { splitFloat } from "../domain/breakdown";
import { denominations } from "../domain/currency";
import { formatMoney } from "../domain/format";
import type { Cents } from "../domain/money";
import { piecesTotal, tillPieces, type TillRow, type TillRows } from "../domain/till";
import { useLocale } from "../i18n/useLocale";
import { CountLayout } from "./CountLayout";
import { DenominationGrid } from "./DenominationGrid";
import { PiecesTable } from "./PiecesTable";
import "./TillCounter.css";

type Props = {
  /** The till's name, beside its total. */
  name: string;
  rows: TillRows;
  /** What the till is meant to keep. */
  float: Cents;
  showWeight: boolean;
  autoScroll: boolean;
  onRowChange: (key: string, row: TillRow) => void;
  /** A button at the end of the total's band. */
  totalAction?: ReactNode;
};

const notes = denominations.filter((d) => d.kind === "note");
const coins = denominations.filter((d) => d.kind === "coin");

type T = ReturnType<typeof useTranslation>["t"];

/** Why nothing is kept as the float, when nothing is; otherwise null. */
function floatEmpty(total: Cents, float: Cents, t: T): string | null {
  if (total === 0) return t("floatEmptyUncounted");
  if (float === 0) return t("floatEmptyZero");
  return null;
}

/** Why nothing goes to the bank, when nothing does; otherwise null. */
function bankEmpty(
  total: Cents,
  float: Cents,
  split: ReturnType<typeof splitFloat>,
  t: T,
  locale: string,
): string | null {
  if (split.bankTotal > 0) return null;
  const target = formatMoney(float, locale);
  if (total === 0) return t("bankEmptyUncounted", { float: target });
  if (total < float) {
    return t("bankEmptyShort", { float: target, short: formatMoney(float - total, locale) });
  }
  if (split.outcome === "over") return t("bankEmptyOver", { float: target });
  return t("bankEmptyExact", { float: target });
}

/** A breakdown, or, when it comes to nothing, why. */
function Breakdown({ why, table }: { why: string | null; table: ReactNode }) {
  return why ? <p className="till__why">{why}</p> : table;
}

/** Counts one till and shows what stays as the float and what goes to the bank. */
export function TillCounter({
  name,
  rows,
  float,
  showWeight,
  autoScroll,
  onRowChange,
  totalAction,
}: Props) {
  const { t } = useTranslation();
  const locale = useLocale();

  const { total, split } = useMemo(() => {
    const pieces = tillPieces(rows, denominations);
    return {
      total: piecesTotal(pieces, denominations),
      split: splitFloat(pieces, denominations, float),
    };
  }, [rows, float]);

  const grid = (kind: typeof notes, last = false) => (
    <DenominationGrid
      denominations={kind}
      endsCount={last}
      rows={rows}
      showWeight={showWeight}
      autoScroll={autoScroll}
      onRowChange={onRowChange}
    />
  );

  // Still counting, or a till that really is short: said in the float's own list, and marked
  // on its button, plainly rather than as an error.
  const short =
    split.outcome === "short" && total > 0
      ? t("floatShort", { amount: formatMoney(float - total, locale) })
      : null;

  return (
    <CountLayout
      notice={<FloatOver float={float} split={split} />}
      total={{ label: t("totalOf", { name }), amount: total, testId: "total-cash" }}
      totalAction={totalAction}
      viewsLabel={t("denomination")}
      views={[
        { id: "coins", label: t("viewCoins"), icon: Coins, content: grid(coins) },
        { id: "notes", label: t("viewNotes"), icon: Banknote, content: grid(notes, true) },
      ]}
      dock={[
        {
          id: "float",
          label: t("float"),
          title: t("floatBreakdown"),
          amount: split.floatTotal,
          alert: short ?? undefined,
          content: (
            <>
              {short && (
                <p className="till__note">
                  <TriangleAlert aria-hidden="true" />
                  <span>{short}</span>
                </p>
              )}
              <Breakdown
                why={floatEmpty(total, float, t)}
                table={<PiecesTable caption={t("floatBreakdown")} pieces={split.float} />}
              />
            </>
          ),
        },
        {
          id: "bank",
          label: t("bank"),
          title: t("bankBreakdown"),
          amount: split.bankTotal,
          testId: "to-bank",
          content: (
            <Breakdown
              why={bankEmpty(total, float, split, t, locale)}
              table={<PiecesTable caption={t("bankBreakdown")} pieces={split.bank} />}
            />
          ),
        },
      ]}
    />
  );
}

/** A band nobody can miss when no choice of the pieces counted makes the float exactly. */
function FloatOver({ float, split }: { float: Cents; split: ReturnType<typeof splitFloat> }) {
  const { t } = useTranslation();
  const locale = useLocale();
  if (split.outcome === "over") {
    return (
      <p className="till__warning">
        <TriangleAlert aria-hidden="true" />
        <span>
          {t("floatOver", {
            target: formatMoney(float, locale),
            nearest: formatMoney(split.floatTotal, locale),
            over: formatMoney(split.floatTotal - float, locale),
          })}
        </span>
      </p>
    );
  }
  return null;
}
