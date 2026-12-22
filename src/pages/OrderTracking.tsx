import { Link, useParams } from "react-router-dom";
import { ArrowLeft, RefreshCw, Info, WifiOff, ShieldAlert } from "lucide-react";
import { useOrderTracking } from "@/hooks/useOrderTracking";
import TrackingConnectionStatus from "@/components/orders/TrackingConnectionStatus";
import OrderTrackingTimeline from "@/components/orders/OrderTrackingTimeline";
import StatusBadge from "@/components/admin/StatusBadge";

function getTrackingErrorCopy(error: Error | null): {
  title: string;
  message: string;
  canRetry: boolean;
  isAuthError: boolean;
} {
  const status = (error as (Error & { status?: number }) | null)?.status;

  if (status === 401) {
    return {
      title: "Session Expired",
      message: "Your session has expired. Please log in again.",
      canRetry: false,
      isAuthError: true,
    };
  }
  if (status === 403 || status === 404) {
    return {
      title: "Order Unavailable",
      message: "This order is unavailable.",
      canRetry: false,
      isAuthError: false,
    };
  }
  if (typeof status === "number" && status >= 500) {
    return {
      title: "Unable to Load Tracking",
      message: "Unable to load tracking information.",
      canRetry: true,
      isAuthError: false,
    };
  }
  return {
    title: "Connection Problem",
    message: "Unable to connect. Please try again.",
    canRetry: true,
    isAuthError: false,
  };
}

const OrderTracking = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const hasToken = typeof window !== "undefined" && Boolean(localStorage.getItem("token"));
  const tracking = useOrderTracking(orderId);
  const order = tracking.data;

  const errorInfo = !hasToken
    ? {
        title: "Session Expired",
        message: "Your session has expired. Please log in again.",
        canRetry: false,
        isAuthError: true,
      }
    : getTrackingErrorCopy(tracking.error);

  return (
    <div className="min-h-screen bg-gradient-coffee px-4 py-10">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/my-orders"
            className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-gold"
          >
            <ArrowLeft size={16} /> Back to My Orders
          </Link>
          <button
            type="button"
            onClick={() => void tracking.refetch()}
            disabled={tracking.isFetching || !hasToken}
            className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-secondary border border-gold/25 text-cream hover:border-gold/60 disabled:opacity-50"
          >
            <RefreshCw size={13} className={tracking.isFetching ? "motion-safe:animate-spin" : ""} />
            Refresh
          </button>
        </div>

        {hasToken && tracking.isLoading ? (
          <div className="bg-card rounded-2xl p-8 gold-border space-y-4">
            <p className="text-sm text-gold font-medium">Loading order tracking...</p>
            <div className="h-6 w-48 bg-secondary rounded motion-safe:animate-pulse" />
            <div className="h-40 bg-secondary rounded-xl motion-safe:animate-pulse" />
          </div>
        ) : !hasToken || tracking.isError || !order ? (
          <div role="alert" className="bg-card rounded-2xl p-8 gold-border text-center space-y-4">
            {errorInfo.isAuthError ? (
              <ShieldAlert className="mx-auto text-destructive" size={32} />
            ) : errorInfo.canRetry ? (
              <WifiOff className="mx-auto text-amber-300" size={32} />
            ) : (
              <Info className="mx-auto text-muted-foreground" size={32} />
            )}
            <h1 className="font-serif text-2xl text-gold">{errorInfo.title}</h1>
            <p className="text-sm text-muted-foreground">{errorInfo.message}</p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {errorInfo.canRetry && (
                <button
                  type="button"
                  onClick={() => void tracking.refetch()}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-gold text-primary-foreground text-xs font-semibold"
                >
                  <RefreshCw size={13} /> Retry
                </button>
              )}
              {errorInfo.isAuthError ? (
                <Link
                  to="/auth"
                  className="inline-block px-5 py-2 rounded-full bg-gold text-primary-foreground text-xs font-semibold"
                >
                  Log In
                </Link>
              ) : (
                <Link
                  to="/my-orders"
                  className="inline-block px-5 py-2 rounded-full bg-secondary border border-border text-cream text-xs font-medium"
                >
                  Back to My Orders
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-card rounded-2xl p-6 gold-border space-y-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Order Tracking</p>
                  <h1 className="font-serif text-2xl text-gold">{order.orderNumber}</h1>
                  {order.createdAt && (
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Placed {new Date(order.createdAt).toLocaleString()}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <StatusBadge status={order.paymentStatus} />
                  <StatusBadge status={order.status} />
                </div>
              </div>

              <TrackingConnectionStatus
                state={tracking.connectionState}
                lastSyncedAt={tracking.lastSyncedAt}
              />
            </div>

            {order.trackingAvailable ? (
              <OrderTrackingTimeline status={order.status} history={order.statusHistory} />
            ) : (
              <div className="flex items-start gap-3 p-4 rounded-xl bg-purple-500/10 border border-purple-400/30 text-purple-200 text-sm">
                <Info size={18} className="shrink-0 mt-0.5" />
                <p>{order.message || "Live tracking is unavailable for this historical order."}</p>
              </div>
            )}

            <div className="border-t border-border pt-4 space-y-2">
              <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Order Items
              </h2>
              <ul className="divide-y divide-border/50 text-sm">
                {order.items.map((item, idx) => (
                  <li key={`${item.id}-${idx}`} className="py-2 flex justify-between gap-3">
                    <span className="text-cream">{item.quantity}× {item.name}</span>
                    <span className="text-gold font-medium">₹{item.price * item.quantity}</span>
                  </li>
                ))}
              </ul>
              <div className="border-t border-gold/30 pt-2 flex justify-between font-semibold text-base">
                <span className="text-cream">Total</span>
                <span className="text-gold">₹{order.total}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default OrderTracking;
