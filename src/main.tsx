import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import { initAnalytics } from "./analytics/analytics";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Notices } from "./components/Notices";
import { isStandalone, watchInstall } from "./state/install";
import { syncSettingsToPage } from "./state/theme";

// Before the first paint, so a forced theme or language never flashes the other one.
syncSettingsToPage();
// Loads nothing unless this build has analytics and the user has allowed it.
initAnalytics();

watchInstall();

// iPhones only show a control's pressed look if the page listens for touches at all.
document.addEventListener("touchstart", () => {}, { passive: true });

// Installed on the home screen, ask the phone to keep the counts for good rather than
// treat them as cache it may clear. Browsers answer this without bothering the user.
if (isStandalone()) void navigator.storage?.persist?.().catch(() => {});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
    {/* Apart from the screens: when one of them has crashed, the notice that a fixed
        version is ready can still appear. If the notices themselves break, they go quiet. */}
    <ErrorBoundary fallback={null}>
      <Notices />
    </ErrorBoundary>
  </StrictMode>,
);
