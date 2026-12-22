import { useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Clock, RefreshCw, ShoppingBag, XCircle } from "lucide-react";
import { usePaymentStatus } from "@/hooks/usePayments";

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
      <div className="min-h-screen bg-gradient-coffee flex items-center justify-center px-4">
        <div className="bg-card rounded-2xl p-8 gold-border text-center max-w-md w-full" role="status">
          <RefreshCw className="w-10 h-10 text-gold mx-auto mb-3 animate-spin" />
          <p className="text-cream">Checking authoritative payment status…</p>
        </div>
      </div>
    );
  }

  if (query.isError || !query.data?.payment) {
    return (
      <div className="min-h-screen bg-gradient-coffee flex items-center justify-center px-4">
        <div className="bg-card rounded-2xl p-8 gold-border text-center max-w-md w-full space-y-4" role="alert">
          <XCircle className="w-12 h-12 text-destructive mx-auto" />
          <h1 className="font-serif text-2xl text-gold">Payment Status Unavailable</h1>
          <p className="text-sm text-muted-foreground">
            Unable to retrieve this simulated payment record. Please do not pay again before checking your orders.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => void query.refetch()} className="px-4 py-2 rounded-full bg-gold text-primary-foreground text-xs font-semibold">
              Retry
            </button>
            <Link to="/my-orders" className="px-4 py-2 rounded-full bg-secondary text-cream text-xs">
              My Orders
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const p = query.data.payment;
  const captured = ["captured", "refund_pending", "partially_refunded", "refunded"].includes(p.status);
  const pending = ["initiated", "provider_order_created", "authorized"].includes(p.status);
  const recon = p.status === "reconciliation_required";

  return (
    <div className="min-h-screen bg-gradient-coffee flex items-center justify-center px-4 py-10">
      <div className="bg-card rounded-2xl p-8 max-w-lg w-full gold-border space-y-5 text-center">
        {captured ? (
          <CheckCircle2 className="w-16 h-16 text-gold mx-auto" />
        ) : recon ? (
          <AlertTriangle className="w-16 h-16 text-amber-400 mx-auto" />
        ) : pending ? (
          <Clock className="w-16 h-16 text-gold mx-auto" />
        ) : (
          <XCircle className="w-16 h-16 text-destructive mx-auto" />
        )}

        <div className="inline-block px-3 py-1 rounded-full bg-gold/15 border border-gold/40 text-gold text-[11px] font-semibold uppercase tracking-wider">
          Test Mode — simulated payment only. No real money charged.
        </div>

        <h1 className="font-serif text-3xl text-gold">
          {captured
            ? "Simulated Payment Verified"
            : recon
            ? "Reconciliation Required"
            : pending
            ? "Verification Pending"
            : "Payment Not Completed"}
        </h1>

        <p className="text-sm text-muted-foreground">
          {captured
            ? "Your simulated Razorpay Test Mode payment was verified by the server."
            : pending || recon
            ? "We are verifying your payment status. Please do not pay again."
            : p.safeFailureReason || "No simulated payment was captured."}
        </p>

        <div className="bg-secondary/60 rounded-xl p-4 text-left text-sm space-y-1.5">
          {p.orderNumber && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">Order Number</span>
              <span className="font-mono text-gold">{p.orderNumber}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-muted-foreground">Amount</span>
            <span className="text-cream font-semibold">₹{p.amount} {p.currency}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Status</span>
            <span className="capitalize text-gold">{p.status.replace(/_/g, " ")}</span>
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          {captured && p.orderId && (
            <Link to={`/orders/${p.orderId}/track`} className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-gold text-primary-foreground text-sm font-semibold">
              <ShoppingBag size={15} /> Track Order
            </Link>
          )}
          {(pending || recon) && (
            <button type="button" onClick={() => void query.refetch()} className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-gold text-primary-foreground text-sm font-semibold">
              <RefreshCw size={14} /> Check Status
            </button>
          )}
          {!captured && !pending && !recon && (
            <Link to="/checkout" className="px-5 py-2 rounded-full bg-gold text-primary-foreground text-sm font-semibold">
              Return to Checkout
            </Link>
          )}
          <Link to="/my-orders" className="px-5 py-2 rounded-full bg-secondary text-cream text-sm">
            My Orders
          </Link>
        </div>
      </div>
    </div>
  );
};

export default PaymentStatus;
