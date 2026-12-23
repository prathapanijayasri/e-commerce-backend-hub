import React from "react";
import { AlertTriangle, Inbox, RefreshCw } from "lucide-react";

export interface PageHeadingProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export const PageHeading = ({ title, description, action }: PageHeadingProps) => (
  <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
    <div className="space-y-1">
      <h1 className="font-serif text-3xl md:text-4xl font-semibold tracking-tight text-foreground">
        {title}
      </h1>
      {description && <p className="text-sm text-muted-foreground max-w-2xl">{description}</p>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </header>
);

export const LoadingState = ({ label = "Loading…" }: { label?: string }) => (
  <div
    role="status"
    aria-live="polite"
    className="surface-card p-8 flex flex-col items-center justify-center gap-3 text-center"
  >
    <RefreshCw className="w-6 h-6 text-primary animate-spin" aria-hidden="true" />
    <p className="text-sm text-muted-foreground">{label}</p>
  </div>
);

export const EmptyState = ({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) => (
  <div className="surface-card p-8 flex flex-col items-center justify-center gap-3 text-center">
    <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center text-primary">
      <Inbox className="w-5 h-5" aria-hidden="true" />
    </div>
    <h2 className="font-serif text-xl text-foreground">{title}</h2>
    <p className="text-sm text-muted-foreground max-w-md">{description}</p>
    {action && <div className="pt-2">{action}</div>}
  </div>
);

export const ErrorState = ({
  title = "Unable to load content",
  description = "Please check your connection and try again.",
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) => (
  <div
    role="alert"
    className="surface-card border-destructive/40 p-8 flex flex-col items-center justify-center gap-3 text-center"
  >
    <div className="w-10 h-10 rounded-full bg-destructive/15 flex items-center justify-center text-destructive">
      <AlertTriangle className="w-5 h-5" aria-hidden="true" />
    </div>
    <h2 className="font-serif text-xl text-foreground">{title}</h2>
    <p className="text-sm text-muted-foreground max-w-md">{description}</p>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="mt-2 px-5 py-2 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity"
      >
        Retry
      </button>
    )}
  </div>
);
