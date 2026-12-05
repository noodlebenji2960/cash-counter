import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import "./styles/base.css";
import { initAnalytics } from "./analytics/analytics";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Notices } from "./components/Notices";
import { syncSettingsToPage } from "./state/theme";

// Before the first paint, so a forced theme or language never flashes the other one.
syncSettingsToPage();
// Loads nothing unless this build has analytics and the user has allowed it.
initAnalytics();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
      <Notices />
    </ErrorBoundary>
  </StrictMode>,
);
