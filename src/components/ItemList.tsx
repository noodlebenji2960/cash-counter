import { useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { splitFloat } from "../domain/breakdown";
import { denominations } from "../domain/currency";
import { formatDateTime, formatMoney } from "../domain/format";
import { safeTotals } from "../domain/safe";
import { piecesTotal, tillPieces } from "../domain/till";
import type { Cashup, Config, ScreenType } from "../domain/types";
import { useLocale } from "../i18n/useLocale";
import { DEFAULT_FLOAT } from "../state/stores";
import { Amount } from "./Amount";
import "./ItemList.css";
import { ItemMenu, type MenuItem } from "./ItemMenu";
import { Link } from "./Link";

type Props = {
  screen: ScreenType;
  config: Config;
  cashup: Cashup;
};

/** How long a finger rests on a tile before its menu opens, as on a Windows phone. */
const HOLD_MS = 500;
/** How far it may wander meanwhile: further is a scroll, not a hold. */
const HOLD_SLOP_PX = 10;

/**
 * The tills, or the safes, each with what was last counted in it. A tap opens one; holding
 * it down (or a right click, or the keyboard's menu key) brings up what else can be done
 * with it.
 */
export function ItemList({ screen, config, cashup }: Props) {
  const { t } = useTranslation();
  const locale = useLocale();
  const [menu, setMenu] = useState<MenuItem | null>(null);
  const hold = useRef<{ timer: number; x: number; y: number } | null>(null);
  // A hold that opened the menu must not also open the till when the finger lifts.
  const held = useRef(false);

  const cancelHold = () => {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  };

  const items =
    screen === "tills"
      ? config.tills.map((till) => {
          const count = cashup.tills[till.id];
          const pieces = tillPieces(count?.rows, denominations);
          const float = cashup.floats[till.id] ?? DEFAULT_FLOAT;
          return {
            ...till,
            total: piecesTotal(pieces, denominations),
            // The same split the till's own screen shows, so the two can never disagree.
            till: { float, toBank: splitFloat(pieces, denominations, float).bankTotal },
            lastUpdated: count?.lastUpdated,
          };
        })
      : config.safes.map((safe) => {
          const count = cashup.safes[safe.id];
          return {
            ...safe,
            total: safeTotals(count?.rows, count?.others, denominations).grandTotal,
            till: undefined,
            lastUpdated: count?.lastUpdated,
          };
        });

  return (
    <>
      <ul className="tiles">
        {items.map((item, index) => {
          const open: MenuItem = { id: item.id, name: item.name, counted: item.total > 0 };
          return (
            // --i staggers the entrance: each tile starts a moment after the one before it.
            <li key={item.id} style={{ "--i": index } as CSSProperties}>
              <Link
                className="tile pressable"
                to={{ screen, view: "detail", id: item.id }}
                // Android, a mouse's right button and the menu key all ask for a context menu.
                onContextMenu={(event: MouseEvent) => {
                  event.preventDefault();
                  cancelHold();
                  setMenu(open);
                }}
                // iPhones never ask, so a finger held still is timed here as well.
                onPointerDown={(event: PointerEvent) => {
                  held.current = false;
                  if (event.pointerType === "mouse") return;
                  cancelHold();
                  const { clientX: x, clientY: y } = event;
                  hold.current = {
                    x,
                    y,
                    timer: window.setTimeout(() => {
                      hold.current = null;
                      held.current = true;
                      setMenu(open);
                    }, HOLD_MS),
                  };
                }}
                onPointerMove={(event: PointerEvent) => {
                  const start = hold.current;
                  if (
                    start &&
                    Math.hypot(event.clientX - start.x, event.clientY - start.y) > HOLD_SLOP_PX
                  ) {
                    cancelHold();
                  }
                }}
                onPointerUp={cancelHold}
                onPointerCancel={cancelHold}
                onClickCapture={(event: MouseEvent) => {
                  if (held.current) {
                    held.current = false;
                    event.preventDefault();
                    event.stopPropagation();
                  }
                }}
              >
                <Amount className="tile__total" value={item.total} />
                <span className="tile__name">{item.name}</span>
                {item.till && (
                  <>
                    <span className="tile__line num">
                      {t("float")}: {formatMoney(item.till.float, locale)}
                    </span>
                    <span className="tile__line num">
                      {t("toBank")}: {formatMoney(item.till.toBank, locale)}
                    </span>
                  </>
                )}
                <span className="tile__line">
                  {item.lastUpdated
                    ? t("updated", { date: formatDateTime(item.lastUpdated, locale) })
                    : t("notUpdated")}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <ItemMenu
        screen={screen}
        item={menu}
        last={items.length <= 1}
        onClose={() => setMenu(null)}
      />
    </>
  );
}
