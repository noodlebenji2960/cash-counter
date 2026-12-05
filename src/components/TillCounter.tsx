import { TriangleAlert } from "lucide-react";
import { useMemo } from "react";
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
  rows: TillRows;
  /** What the till is meant to keep. */
  float: Cents;
  showWeight: boolean;
  autoScroll: boolean;
  onRowChange: (key: string, row: TillRow) => void;
};

const notes = denominations.filter((d) => d.kind === "note");
const coins = denominations.filter((d) => d.kind === "coin");

/** Counts one till and shows what stays as the float and what goes to the bank. */
export function TillCounter({ rows, float, showWeight, autoScroll, onRowChange }: Props) {
  const { t } = useTranslation();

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

  return (
    <CountLayout
      notice={<FloatNote total={total} float={float} split={split} />}
      viewsLabel={t("denomination")}
      views={[
        { id: "coins", label: t("viewCoins"), content: grid(coins) },
        { id: "notes", label: t("viewNotes"), content: grid(notes, true) },
      ]}
      dock={[
        {
          id: "float",
          label: t("float"),
          title: t("floatBreakdown"),
          amount: split.floatTotal,
          content: (
            <PiecesTable
              caption={t("floatBreakdown")}
              pieces={split.float}
              total={split.floatTotal}
            />
          ),
        },
        { id: "total", label: t("totalCash"), amount: total, main: true, testId: "total-cash" },
        {
          id: "bank",
          label: t("bank"),
          title: t("bankBreakdown"),
          amount: split.bankTotal,
          testId: "to-bank",
          content: (
            <PiecesTable caption={t("bankBreakdown")} pieces={split.bank} total={split.bankTotal} />
          ),
        },
      ]}
    />
  );
}

/** How the float came out, when there is something to say about it. */
function FloatNote({
  total,
  float,
  split,
}: {
  total: Cents;
  float: Cents;
  split: ReturnType<typeof splitFloat>;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  // Still counting, or a till that really is short: said plainly, not as an error.
  if (split.outcome === "short" && total > 0) {
    return (
      <p className="till__note">
        {t("floatShort", { amount: formatMoney(float - total, locale) })}
      </p>
    );
  }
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
