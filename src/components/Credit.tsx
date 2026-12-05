import { useTranslation } from "react-i18next";
import "./Credit.css";

/**
 * Who made the app, linking to their GitHub profile. Both come from the build (the owner of
 * the repository it was built from): a copy without them shows no footer.
 */
export function Credit() {
  const { t } = useTranslation();
  const name = import.meta.env.VITE_AUTHOR_NAME;
  const url = import.meta.env.VITE_AUTHOR_URL;
  if (!name || !url) return null;

  return (
    <footer className="credit">
      {t("madeBy")}{" "}
      <a href={url} target="_blank" rel="noreferrer">
        {name}
      </a>
    </footer>
  );
}
