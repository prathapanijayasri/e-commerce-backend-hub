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
      <div className="min-h-screen bg-background flex items-center justify-center text-cream">
        <div className="flex items-center gap-3">
          <Loader2 className="animate-spin text-gold" size={22} />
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
          <div className="bg-card gold-border rounded-2xl p-8 max-w-md text-center space-y-4">
            <ShieldAlert className="mx-auto text-destructive" size={40} />
            <h1 className="font-serif text-2xl text-gold">Access Denied</h1>
            <p className="text-sm text-muted-foreground">
              Administrator privileges are required to view this portal.
            </p>
            <Link
              to="/"
              className="inline-block px-5 py-2.5 rounded-full bg-gradient-to-r from-gold to-gold-light text-primary-foreground text-sm font-semibold"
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
        <div className="bg-card gold-border rounded-2xl p-8 max-w-md text-center space-y-4">
          <WifiOff className="mx-auto text-amber-300" size={40} />
          <h1 className="font-serif text-2xl text-gold">Connection Issue</h1>
          <p className="text-sm text-muted-foreground">
            Unable to verify administrator access right now. Check that your backend server is running and retry.
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void meQuery.refetch()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-gold to-gold-light text-primary-foreground text-sm font-semibold"
            >
              <RefreshCw size={14} /> Retry
            </button>
            <Link
              to="/"
              className="inline-block px-5 py-2.5 rounded-full bg-secondary border border-border text-cream text-sm"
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
