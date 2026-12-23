import { useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Clock, RefreshCw, ShoppingBag, XCircle } from "lucide-react";
import { usePaymentStatus } from "@/hooks/usePayments";
import { LoadingState } from "@/components/design-system/FeedbackStates";
import StatusBadge from "@/components/admin/StatusBadge";

const PaymentStatus = () => {
  const { paymentId } = useParams<{ paymentId: string }>();
  const navigate = useNavigate();
  const query = usePaymentStatus(paymentId);

  useEffect(() => {
    if (!localStorage.getItem("token")) {
      navigate("/auth");
      return;
    }
    const err = query.error as (Error & { status?: number }) | null;
    if (err?.status === 401) {
      localStorage.removeItem("token");
      navigate("/auth");
    }
  }, [navigate, query.error]);

  if (query.isLoading) {
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-background flex items-center justify-center px-4 focus:outline-none">
        <div className="max-w-md w-full">
          <LoadingState label="Checking authoritative payment status…" />
        </div>
      </main>
    );
  }

  if (query.isError || !query.data?.payment) {
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-background flex items-center justify-center px-4 focus:outline-none">
        <div className="surface-card p-8 text-center max-w-md w-full space-y-4" role="alert">
          <XCircle className="w-12 h-12 text-destructive mx-auto" aria-hidden="true" />
          <h1 className="font-serif text-2xl font-semibold text-foreground">Payment Status Unavailable</h1>
          <p className="text-sm text-muted-foreground">
            Unable to retrieve this simulated payment record. Please do not pay again before checking your orders.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="px-5 py-2 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90"
            >
              Retry
            </button>
            <Link
              to="/my-orders"
              className="px-5 py-2 rounded-full bg-secondary border border-border text-foreground text-xs font-medium"
            >
              My Orders
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const p = query.data.payment;
  const captured = ["captured", "refund_pending", "partially_refunded", "refunded"].includes(p.status);
  const pending = ["initiated", "provider_order_created", "authorized"].includes(p.status);
  const recon = p.status === "reconciliation_required";
  const remaining = Math.max(0, p.amount - (p.refundedAmount || 0));

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-background flex items-center justify-center px-4 py-10 md:py-14 focus:outline-none">
      <div className="surface-card p-8 max-w-lg w-full space-y-6 text-center">
        {captured ? (
          <CheckCircle2 className="w-16 h-16 text-primary mx-auto" aria-hidden="true" />
        ) : recon ? (
          <AlertTriangle className="w-16 h-16 text-warning mx-auto" aria-hidden="true" />
        ) : pending ? (
          <Clock className="w-16 h-16 text-info mx-auto" aria-hidden="true" />
        ) : (
          <XCircle className="w-16 h-16 text-destructive mx-auto" aria-hidden="true" />
        )}

        <div className="inline-block px-3 py-1 rounded-full bg-primary/15 border border-primary/35 text-primary text-[11px] font-semibold uppercase tracking-wider">
          Test Mode — simulated payment only. No real money charged.
        </div>

        <h1 className="font-serif text-3xl font-semibold text-foreground">
          {captured
            ? "Simulated Payment Verified"
            : recon
            ? "Reconciliation Required"
            : pending
            ? "Payment Verification Pending"
            : "Payment Not Completed"}
        </h1>

        <p className="text-sm text-muted-foreground leading-relaxed">
          {captured
            ? "Your simulated Razorpay Test Mode payment was verified by the server."
            : pending || recon
            ? "We are verifying your payment status. Please do not pay again."
            : p.safeFailureReason || "No simulated payment was captured."}
        </p>

        <dl className="bg-secondary/50 border border-border rounded-xl p-4 text-left text-sm space-y-2">
          {p.orderNumber && (
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Order Number</dt>
              <dd className="font-mono text-primary font-medium">{p.orderNumber}</dd>
            </div>
          )}
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Captured / Amount</dt>
            <dd className="text-warm-cream font-semibold numeric-tabular">
              ₹{p.amount} {p.currency}
            </dd>
          </div>
          {p.refundedAmount > 0 && (
            <>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Simulated Refunded</dt>
                <dd className="text-info font-medium numeric-tabular">₹{p.refundedAmount}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Remaining Simulated</dt>
                <dd className="text-foreground font-medium numeric-tabular">₹{remaining}</dd>
              </div>
            </>
          )}
          <div className="flex justify-between items-center gap-3 pt-1 border-t border-border/60">
            <dt className="text-muted-foreground">Status</dt>
            <dd><StatusBadge status={p.status} /></dd>
          </div>
        </dl>

        <div className="flex flex-wrap justify-center gap-3">
          {captured && p.orderId && (
            <Link
              to={`/orders/${p.orderId}/track`}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90"
            >
              <ShoppingBag size={15} aria-hidden="true" /> Track Order
            </Link>
          )}
          {(pending || recon) && (
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90"
            >
              <RefreshCw size={14} aria-hidden="true" /> Check Status
            </button>
          )}
          {!captured && !pending && !recon && (
            <Link
              to="/checkout"
              className="px-5 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90"
            >
              Return to Checkout
            </Link>
          )}
          <Link
            to="/my-orders"
            className="px-5 py-2.5 rounded-full bg-secondary border border-border text-foreground text-sm font-medium hover:bg-secondary/80"
          >
            My Orders
          </Link>
        </div>
      </div>
    </main>
  );
};

export default PaymentStatus;
