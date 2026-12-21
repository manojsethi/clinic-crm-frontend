import React from "react";
import { reportError } from "../utils/errorReporter";

type State = { crashed: boolean };

/** Catches page crashes: reports them and shows a friendly reload screen. */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { crashed: false };

  static getDerivedStateFromError(): State {
    return { crashed: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    reportError({
      kind: "app_crash",
      message: `Page crashed: ${error.message}`.slice(0, 300),
      stack: `${error.stack ?? ""}\n--- component stack ---${info.componentStack ?? ""}`.slice(0, 4000),
    });
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <div className="soft-canvas flex min-h-screen items-center justify-center p-6">
        <div className="max-w-sm text-center">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-3xl ring-1 ring-rose-100">
            ⚠️
          </div>
          <h1 className="m-0 text-2xl font-bold text-slate-900">Something went wrong</h1>
          <p className="m-0 mt-2 text-[15px] text-slate-500">
            The problem has been reported automatically. Please reload the page and try again.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-6 h-12 w-full cursor-pointer rounded-xl border-0 bg-teal-600 text-[16px] font-semibold text-white hover:bg-teal-700"
          >
            Reload page
          </button>
        </div>
      </div>
    );
  }
}
