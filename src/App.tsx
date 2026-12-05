import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { trackPageView } from "./analytics/analytics";
import "./App.css";
import { AppHeader } from "./components/AppHeader";
import { Credit } from "./components/Credit";
import { DetailScreen } from "./components/DetailScreen";
import { HistoryScreen } from "./components/HistoryScreen";
import { ItemList } from "./components/ItemList";
import { SettingsDialog } from "./components/SettingsDialog";
import { useStore } from "./state/persistentStore";
import { navDirection, routeHash, useRoute } from "./state/route";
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
    <div className={`app ${view === "detail" ? "app--wide" : ""}`}>
      <main className="app__main">
        {route.view === "list" && (
          <AppHeader screen={screen} onOpenSettings={() => setSettingsOpen(true)} />
        )}

        {/* A new element for every address, so each screen plays its entrance: sliding in
            from the right going deeper, from the left coming back, fading between tabs. */}
        <div className="screen" data-nav={navDirection()} key={routeHash(route)}>
          {route.view === "list" && <ItemList screen={screen} config={config} cashup={cashup} />}
          {route.view === "detail" && <DetailScreen screen={screen} id={route.id} />}
          {route.view === "history" && <HistoryScreen screen={screen} id={route.id} />}
        </div>
      </main>

      {/* Beside the main content, not inside it: that is what makes it the page's footer. */}
      <Credit />

      {route.view === "list" && (
        <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      )}
    </div>
  );
}
