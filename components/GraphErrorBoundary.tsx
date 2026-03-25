"use client";

import React, { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class GraphErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(err: Error): State {
    return { hasError: true, message: err.message || "Graph failed to render" };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("GraphErrorBoundary:", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback ?? (
          <div className="flex h-full min-h-[320px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-amber-200 bg-amber-50/50 p-8 text-center">
            <p className="text-sm font-medium text-amber-900">Graph visualization error</p>
            <p className="max-w-md text-xs text-amber-800/90">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: "" })}
              className="rounded-lg bg-amber-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-900"
            >
              Try again
            </button>
          </div>
        )
      );
    }
    return this.props.children;
  }
}
