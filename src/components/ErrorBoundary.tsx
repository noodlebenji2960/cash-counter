import { Component, type ErrorInfo, type ReactNode } from "react";
import { errorName, track } from "../analytics/analytics";
import i18n from "../i18n";
import { HOME, routeHash } from "../state/route";
import { reloadToLatest } from "../state/update";

type Props = {
  children: ReactNode;
  /** Shown instead of the full-screen message: for parts the app can do without. */
  fallback?: ReactNode;
};
type State = { failed: boolean; reloading: boolean };

/**
 * Last line of defence: if a screen throws, say so and offer a way out instead of leaving
 * a blank page. Counts are written to storage as they are typed, so nothing is lost.
 *
 * Reloading first fetches a newer version of the app if there is one, since the one running
 * is the one that broke. "Start again" also goes back to the first screen, in case it is
 * this screen's address that cannot be shown.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false, reloading: false };

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(error, info.componentStack);
    track({ name: "exception", params: { description: errorName(error), fatal: true } });
  }

  private reload(toStart: boolean): void {
    if (toStart) window.history.replaceState(null, "", routeHash(HOME));
    this.setState({ reloading: true });
    void reloadToLatest();
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    if (this.props.fallback !== undefined) return this.props.fallback;
    return (
      <main className="app app--message" role="alert" aria-busy={this.state.reloading}>
        <h1>{i18n.t("errorTitle")}</h1>
        <p>{i18n.t("errorMessage")}</p>
        <button
          type="button"
          className="button button--primary"
          disabled={this.state.reloading}
          onClick={() => this.reload(false)}
        >
          {i18n.t("reload")}
        </button>
        <button
          type="button"
          className="button"
          disabled={this.state.reloading}
          onClick={() => this.reload(true)}
        >
          {i18n.t("errorStartAgain")}
        </button>
      </main>
    );
  }
}
