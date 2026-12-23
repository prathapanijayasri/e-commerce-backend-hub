import React, { Component, ErrorInfo, ReactNode } from "react";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";

interface AdminErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
  title?: string;
}

interface AdminErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AdminErrorBoundary extends Component<AdminErrorBoundaryProps, AdminErrorBoundaryState> {
  state: AdminErrorBoundaryState = {
    hasError: false,
    message: "",
  };

  static getDerivedStateFromError(error: Error): AdminErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "An unexpected error occurred while rendering this view.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) {
      // Safe development diagnostic (no tokens, passwords, or customer data)
      console.error("[AdminErrorBoundary]", error.name, error.message, info.componentStack);
    }
  }

  componentDidUpdate(prevProps: AdminErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: "" });
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, message: "" });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className="surface-card border-destructive/30 p-8 max-w-lg mx-auto my-10 text-center space-y-4"
      >
        <AlertTriangle className="mx-auto text-destructive" size={36} aria-hidden="true" />
        <h2 className="font-serif text-2xl text-foreground">
          {this.props.title || "Unable to display this admin view"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {this.state.message}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={this.handleRetry}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <RefreshCw size={14} aria-hidden="true" /> Retry
          </button>
          <a
            href="/admin"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-secondary border border-border text-foreground text-xs font-medium hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Home size={14} aria-hidden="true" /> Admin Overview
          </a>
        </div>
      </div>
    );
  }
}

export default AdminErrorBoundary;
