import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { screenKind, trackPageView } from "./analytics/analytics";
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

/**
 * Moving to another screen takes the keyboard's and the screen reader's place along: to the
 * new screen's heading going in, and back to the tile that was opened coming out. Without
 * this, focus is left on a link that is no longer there. Switching tabs keeps it on the tab.
 */
function useFocusOnArrival(address: string): void {
  const cameFrom = useRef(address);
  useEffect(() => {
    const from = cameFrom.current;
    cameFrom.current = address;
    if (from === address || navDirection() === "tab") return;

    const opened =
      navDirection() === "back"
        ? [...document.querySelectorAll<HTMLElement>(".screen a")].find(
            (link) => link.getAttribute("href") === from,
          )
        : undefined;
    // The screen has already been scrolled to where it belongs.
    (opened ?? document.querySelector<HTMLElement>(".app h1"))?.focus({ preventScroll: true });
  }, [address]);
}

export default function App() {
  const { t } = useTranslation();
  const route = useRoute();
  const config = useStore(configStore);
  const cashup = useStore(cashupStore);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const address = routeHash(route);

  // Statistics (if allowed) hear which kind of screen is showing, not which till.
  const kind = screenKind(route);
  useEffect(() => {
    trackPageView(kind);
  }, [kind]);

  // The tab's title says which kind of screen this is: "Tills · Cash Counter". It leaves the
  // till's own name out, because Google's tag reads page titles.
  const screenName = route.view === "history" ? t("history") : t(route.screen);
  useEffect(() => {
    document.title = `${screenName} · ${t("appName")}`;
  }, [screenName, t]);

  useFocusOnArrival(address);

  return (
    <div className={`app ${route.view === "detail" ? "app--wide" : ""}`}>
      <main className="app__main">
        {route.view === "list" && (
          <AppHeader screen={route.screen} onOpenSettings={() => setSettingsOpen(true)} />
        )}

        {/* A new element for every address, so each screen plays its entrance: sliding in
            from the right going deeper, from the left coming back, fading between tabs. */}
        <div className="screen" data-nav={navDirection()} key={address}>
          {route.view === "list" && (
            <ItemList screen={route.screen} config={config} cashup={cashup} />
          )}
          {route.view === "detail" && <DetailScreen screen={route.screen} id={route.id} />}
          {route.view === "history" && <HistoryScreen series={route.series} id={route.id} />}
        </div>
      </main>

      {/* Beside the main content, not inside it: that is what makes it the page's footer.
          A count's screen has its total and buttons at the foot instead, over where it would be. */}
      {route.view !== "detail" && <Credit />}

      {route.view === "list" && (
        <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      )}
    </div>
  );
}
