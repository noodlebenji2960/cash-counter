import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { trackPageView } from "./analytics/analytics";
import "./App.css";
import { AppHeader } from "./components/AppHeader";
import { DetailScreen } from "./components/DetailScreen";
import { HistoryScreen } from "./components/HistoryScreen";
import { ItemList } from "./components/ItemList";
import { SettingsDialog } from "./components/SettingsDialog";
import { useStore } from "./state/persistentStore";
import { useRoute } from "./state/route";
import { cashupStore, configStore } from "./state/stores";

export default function App() {
  const { t } = useTranslation();
  const route = useRoute();
  const config = useStore(configStore);
  const cashup = useStore(cashupStore);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Statistics (if allowed) hear which kind of screen is showing, not which till.
  const { screen, view } = route;
  useEffect(() => {
    trackPageView({ screen, view });
  }, [screen, view]);

  // The tab's title says which kind of screen this is: "Tills · Cash Counter". It leaves the
  // till's own name out, because Google's tag reads page titles.
  const screenName = view === "history" ? t("history") : t(screen);
  useEffect(() => {
    document.title = `${screenName} · ${t("appName")}`;
  }, [screenName, t]);

  return (
    <main className={`app ${route.view === "detail" ? "app--wide" : ""}`}>
      {route.view === "list" && (
        <>
          <AppHeader screen={route.screen} onOpenSettings={() => setSettingsOpen(true)} />
          <ItemList screen={route.screen} config={config} cashup={cashup} />
          <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
        </>
      )}
      {route.view === "detail" && (
        // A different till is a different count: start its screen afresh.
        <DetailScreen key={route.id} screen={route.screen} id={route.id} />
      )}
      {route.view === "history" && <HistoryScreen screen={route.screen} id={route.id} />}
    </main>
  );
}
