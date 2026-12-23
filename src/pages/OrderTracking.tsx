import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Info, RefreshCw, ShieldAlert, WifiOff } from "lucide-react";
import { useOrderTracking } from "@/hooks/useOrderTracking";
import TrackingConnectionStatus from "@/components/orders/TrackingConnectionStatus";
import OrderTrackingTimeline from "@/components/orders/OrderTrackingTimeline";
import StatusBadge from "@/components/admin/StatusBadge";
import { LoadingState, PageHeading } from "@/components/design-system/FeedbackStates";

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

  const headingTitle =
    order?.status === "cancelled"
      ? "Order Cancelled"
      : order?.status === "completed"
      ? "Order Completed"
      : order?.trackingAvailable
      ? "Good things are brewing."
      : "Order Details";

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-10 md:py-14 focus:outline-none">
      <div className="max-w-4xl mx-auto space-y-8">
        <PageHeading
          title={order ? headingTitle : "Order Tracking"}
          description={order ? `Order ${order.orderNumber}` : "Follow your coffee order status and fulfillment history."}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/my-orders"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-border text-xs font-medium text-foreground hover:bg-secondary transition-colors"
              >
                <ArrowLeft size={14} aria-hidden="true" /> Back to My Orders
              </Link>
              <button
                type="button"
                onClick={() => void tracking.refetch()}
                disabled={tracking.isFetching || !hasToken}
                className="inline-flex items-center gap-1.5 text-xs px-4 py-2 rounded-full bg-secondary border border-border text-foreground hover:border-primary/50 disabled:opacity-50 transition-colors"
              >
                <RefreshCw size={13} className={tracking.isFetching ? "motion-safe:animate-spin" : ""} aria-hidden="true" />
                Refresh
              </button>
            </div>
          }
        />

        {hasToken && tracking.isLoading ? (
          <LoadingState label="Loading order tracking..." />
        ) : !hasToken || tracking.isError || !order ? (
          <div role="alert" className="surface-card p-8 text-center space-y-4 max-w-lg mx-auto">
            {errorInfo.isAuthError ? (
              <ShieldAlert className="mx-auto text-destructive" size={32} aria-hidden="true" />
            ) : errorInfo.canRetry ? (
              <WifiOff className="mx-auto text-warning" size={32} aria-hidden="true" />
            ) : (
              <Info className="mx-auto text-muted-foreground" size={32} aria-hidden="true" />
            )}
            <h2 className="font-serif text-2xl text-foreground">{errorInfo.title}</h2>
            <p className="text-sm text-muted-foreground">{errorInfo.message}</p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {errorInfo.canRetry && (
                <button
                  type="button"
                  onClick={() => void tracking.refetch()}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90"
                >
                  <RefreshCw size={13} aria-hidden="true" /> Retry
                </button>
              )}
              {errorInfo.isAuthError ? (
                <Link
                  to="/auth"
                  className="inline-block px-5 py-2 rounded-full bg-primary text-primary-foreground text-xs font-semibold"
                >
                  Log In
                </Link>
              ) : (
                <Link
                  to="/my-orders"
                  className="inline-block px-5 py-2 rounded-full bg-secondary border border-border text-foreground text-xs font-medium"
                >
                  Back to My Orders
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-7 surface-card p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-[0.14em]">
                    Order Reference
                  </p>
                  <h2 className="font-mono text-base font-semibold text-primary break-all">
                    {order.orderNumber}
                  </h2>
                  {order.createdAt && (
                    <p className="text-xs text-muted-foreground">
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

              {order.trackingAvailable ? (
                <OrderTrackingTimeline status={order.status} history={order.statusHistory} />
              ) : (
                <div className="flex items-start gap-3 p-4 rounded-xl bg-secondary/60 border border-border text-warm-cream text-sm">
                  <Info size={18} className="shrink-0 mt-0.5 text-primary" aria-hidden="true" />
                  <p>
                    {order.message ||
                      "This order was created before enhanced tracking was introduced. Some tracking and payment information may not be available."}
                  </p>
                </div>
              )}
            </section>

            <aside className="lg:col-span-5 surface-card p-6 space-y-4">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                Order Summary
              </h2>
              <ul className="divide-y divide-border/60 text-sm">
                {order.items.map((item, idx) => (
                  <li key={`${item.id}-${idx}`} className="py-2.5 flex justify-between gap-3">
                    <span className="text-foreground numeric-tabular">
                      {item.quantity}× {item.name}
                    </span>
                    <span className="text-warm-cream font-medium numeric-tabular shrink-0">
                      ₹{item.price * item.quantity}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="border-t border-border pt-3 flex justify-between items-baseline">
                <span className="text-sm font-medium text-muted-foreground">Total (INR)</span>
                <span className="text-2xl font-semibold text-primary numeric-tabular">₹{order.total}</span>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                {order.paymentStatus === "test_paid" ||
                order.paymentStatus === "test_refund_pending" ||
                order.paymentStatus === "test_partially_refunded" ||
                order.paymentStatus === "test_refunded"
                  ? "Test payment — simulated transaction. No real money was charged."
                  : order.paymentStatus === "demo_unpaid"
                  ? "Demo order — no real payment collected."
                  : "Historical payment status preserved as recorded."}
              </p>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
};

export default OrderTracking;
