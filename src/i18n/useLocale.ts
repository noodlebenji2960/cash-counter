import { useTranslation } from "react-i18next";
import { formatLocale } from ".";

/** The locale to format amounts and dates with; changes with the app's language. */
export function useLocale(): string {
  const { i18n } = useTranslation();
  return formatLocale(i18n.language);
}
