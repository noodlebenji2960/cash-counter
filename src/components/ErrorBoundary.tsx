import { Component, type ErrorInfo, type ReactNode } from "react";
import { track } from "../analytics/analytics";
import i18n from "../i18n";

type Props = { children: ReactNode };
type State = { failed: boolean };

/**
 * Last line of defence: if a screen throws, say so and offer a reload instead of leaving a
 * blank page. Counts are written to storage as they are typed, so nothing is lost.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(error, info.componentStack);
    // Only the kind of error ("TypeError"): a message could quote something the user typed.
    track({ name: "exception", params: { description: error.name, fatal: true } });
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="app app--message" role="alert">
        <h1>{i18n.t("errorTitle")}</h1>
        <p>{i18n.t("errorMessage")}</p>
        <button
          type="button"
          className="button button--primary"
          onClick={() => window.location.reload()}
        >
          {i18n.t("reload")}
        </button>
      </main>
    );
  }
}
