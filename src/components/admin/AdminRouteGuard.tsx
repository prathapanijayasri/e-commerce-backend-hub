import { ReactNode } from "react";
import { Navigate, Link } from "react-router-dom";
import { ShieldAlert, Loader2, WifiOff, RefreshCw } from "lucide-react";
import { useAdminMe } from "@/hooks/useAdmin";

interface AdminRouteGuardProps {
  children: ReactNode;
}

const AdminRouteGuard = ({ children }: AdminRouteGuardProps) => {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  const meQuery = useAdminMe();

  if (!token) {
    return <Navigate to="/auth" replace />;
  }

  // Only show full-screen verifying state during initial load — never during background refetches
  if (meQuery.isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center text-foreground" role="status" aria-live="polite">
        <div className="flex items-center gap-3">
          <Loader2 className="animate-spin text-primary" size={22} aria-hidden="true" />
          <span className="text-sm">Verifying administrator access…</span>
        </div>
      </div>
    );
  }

  if (meQuery.isError) {
    const status = (meQuery.error as Error & { status?: number })?.status;

    if (status === 401) {
      return <Navigate to="/auth" replace />;
    }

    if (status === 403) {
      return (
        <div className="min-h-screen bg-background flex items-center justify-center p-6">
          <div className="surface-card border-destructive/30 p-8 max-w-md text-center space-y-4">
            <ShieldAlert className="mx-auto text-destructive" size={40} aria-hidden="true" />
            <h1 className="font-serif text-2xl text-foreground">Access Denied</h1>
            <p className="text-sm text-muted-foreground">
              Administrator privileges are required to view this portal.
            </p>
            <Link
              to="/"
              className="inline-block px-5 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Return to Storefront
            </Link>
          </div>
        </div>
      );
    }

    // Temporary network or 5xx server error — do NOT log out or falsely show Access Denied
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <div className="surface-card p-8 max-w-md text-center space-y-4">
          <WifiOff className="mx-auto text-warning" size={40} aria-hidden="true" />
          <h1 className="font-serif text-2xl text-foreground">Connection Issue</h1>
          <p className="text-sm text-muted-foreground">
            Unable to verify administrator access right now. Check that your backend server is running and retry.
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void meQuery.refetch()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RefreshCw size={14} aria-hidden="true" /> Retry
            </button>
            <Link
              to="/"
              className="inline-block px-5 py-2.5 rounded-full bg-secondary border border-border text-foreground text-sm hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Storefront
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

export default AdminRouteGuard;
