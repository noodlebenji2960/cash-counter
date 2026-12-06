import { ChartLine, Eraser, Pencil, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { ScreenType } from "../domain/types";
import {
  clearSafe,
  clearTill,
  removeSafe,
  removeTill,
  renameSafe,
  renameTill,
} from "../state/actions";
import { navigate } from "../state/route";
import { Dialog } from "./Dialog";
import "./ItemMenu.css";

export type MenuItem = {
  id: string;
  name: string;
  /** Whether anything is counted in it, so there is something to clear. */
  counted: boolean;
};

type Props = {
  screen: ScreenType;
  /** The till or safe whose menu is open, if any. */
  item: MenuItem | null;
  /** It is the only one left: the app needs at least one, so it cannot be removed. */
  last: boolean;
  onClose: () => void;
};

type Step = "menu" | "rename" | "clear" | "remove";

/**
 * What can be done to a till or safe, opened by holding its tile down: see its history,
 * rename it, clear its count, or remove it. Clearing and removing ask first, in the same sheet.
 */
export function ItemMenu({ screen, item, last, onClose }: Props) {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>("menu");
  const [name, setName] = useState("");
  // Each time a menu opens it starts at its list of choices.
  const [openFor, setOpenFor] = useState<string | null>(null);
  if ((item?.id ?? null) !== openFor) {
    setOpenFor(item?.id ?? null);
    setStep("menu");
    setName(item?.name ?? "");
  }

  const tills = screen === "tills";
  const done = () => onClose();

  const rename = (event: FormEvent) => {
    event.preventDefault();
    if (!item) return;
    // An empty name keeps the old one: every till needs a name to be told apart.
    const trimmed = name.trim();
    if (trimmed) (tills ? renameTill : renameSafe)(item.id, trimmed);
    done();
  };

  const footer = (confirm: {
    label: string;
    danger?: boolean;
    form?: string;
    act?: () => void;
  }) => (
    <>
      <button type="button" className="button" onClick={() => setStep("menu")}>
        {t("cancel")}
      </button>
      <button
        type={confirm.form ? "submit" : "button"}
        form={confirm.form}
        className={`button ${confirm.danger ? "button--danger" : "button--primary"}`}
        onClick={confirm.act}
      >
        {confirm.label}
      </button>
    </>
  );

  let title = item?.name ?? "";
  let body = null;
  let buttons = undefined;
  if (item && step === "menu") {
    body = (
      <div className="menu__choices">
        <button
          type="button"
          className="button button--block"
          onClick={() => {
            done();
            navigate({ view: "history", series: screen, id: item.id });
          }}
        >
          <ChartLine aria-hidden="true" />
          {t("viewHistory")}
        </button>
        <button type="button" className="button button--block" onClick={() => setStep("rename")}>
          <Pencil aria-hidden="true" />
          {t("rename")}
        </button>
        <button
          type="button"
          className="button button--block"
          disabled={!item.counted}
          onClick={() => setStep("clear")}
        >
          <Eraser aria-hidden="true" />
          {t("clearCount")}
        </button>
        <button
          type="button"
          className="button button--block button--danger"
          disabled={last}
          onClick={() => setStep("remove")}
        >
          <Trash2 aria-hidden="true" />
          {t("remove")}
        </button>
        {last && <p className="muted">{t(tills ? "lastTill" : "lastSafe")}</p>}
      </div>
    );
  } else if (item && step === "rename") {
    title = t("renameItem", { name: item.name });
    body = (
      <form id="item-rename" onSubmit={rename}>
        <input
          className="input"
          aria-label={t("itemName", { name: item.name })}
          value={name}
          maxLength={40}
          enterKeyHint="done"
          // Rename was just chosen: typing goes here next.
          // oxlint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => setName(event.target.value)}
        />
      </form>
    );
    buttons = footer({ label: t("save"), form: "item-rename" });
  } else if (item && step === "clear") {
    title = t("clearCount");
    body = <p>{t("clearWhat")}</p>;
    buttons = footer({
      label: t("clearCount"),
      danger: true,
      act: () => {
        (tills ? clearTill : clearSafe)(item.id);
        done();
      },
    });
  } else if (item && step === "remove") {
    title = t("removeItemTitle", { name: item.name });
    body = <p>{t("removeItemMessage")}</p>;
    buttons = footer({
      label: t("remove"),
      danger: true,
      act: () => {
        (tills ? removeTill : removeSafe)(item.id);
        done();
      },
    });
  }

  return (
    <Dialog open={item !== null} title={title} onClose={onClose} footer={buttons}>
      {body}
    </Dialog>
  );
}
