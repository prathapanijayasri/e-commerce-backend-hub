import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useAdminPayments, paymentApiFetch } from "@/hooks/usePayments";
import StatusBadge from "@/components/admin/StatusBadge";
import AdminEmptyState from "@/components/admin/AdminEmptyState";
import { PageHeading, LoadingState, ErrorState } from "@/components/design-system/FeedbackStates";

const Payments = () => {
  const [status, setStatus] = useState("all");
  const [reconcilingId, setReconcilingId] = useState<string | null>(null);
  const query = useAdminPayments(status);
  const summary = query.data?.summary;
  const items = query.data?.items || [];

  const handleReconcile = async (paymentId: string) => {
    if (reconcilingId) return;
    setReconcilingId(paymentId);
    try {
      await paymentApiFetch(`/api/admin/payments/${encodeURIComponent(paymentId)}/reconcile`, {
        method: "POST",
      });
      toast.success("Payment reconciliation completed.");
      void query.refetch();
    } catch (err) {
      toast.error((err as Error)?.message || "Reconciliation failed.");
    } finally {
      setReconcilingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Test Mode Payments"
        description="Razorpay Test Mode monitoring only. Simulated payment value is never counted as real verified revenue. Production Razorpay remains disabled."
        action={
          <button
            type="button"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-secondary border border-border text-xs font-medium text-foreground hover:border-primary/50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <RefreshCw size={14} className={query.isFetching ? "animate-spin" : ""} aria-hidden="true" /> Refresh
          </button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card p-4">
          <p className="text-xs text-muted-foreground">Test Attempts</p>
          <p className="text-2xl font-serif font-semibold text-foreground numeric-tabular mt-1">
            {summary?.attempts ?? 0}
          </p>
        </div>
        <div className="surface-card p-4">
          <p className="text-xs text-muted-foreground">Simulated Captured</p>
          <p className="text-2xl font-serif font-semibold text-primary numeric-tabular mt-1">
            ₹{summary?.simulatedCapturedValue ?? 0}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {summary?.capturedCount ?? 0} captured (NOT real revenue)
          </p>
        </div>
        <div className="surface-card p-4">
          <p className="text-xs text-muted-foreground">Net Simulated Value</p>
          <p className="text-2xl font-serif font-semibold text-foreground numeric-tabular mt-1">
            ₹{summary?.netSimulatedValue ?? 0}
          </p>
          <p className="text-[11px] text-muted-foreground numeric-tabular">
            Simulated refunded: ₹{summary?.simulatedRefundedValue ?? 0}
          </p>
        </div>
        <div className="surface-card p-4">
          <p className="text-xs text-muted-foreground">Verified Real Revenue</p>
          <p className="text-2xl font-serif font-semibold text-success numeric-tabular mt-1">
            ₹{summary?.verifiedRealPaidRevenue ?? 0}
          </p>
          <p className="text-[11px] text-muted-foreground">Test Mode only — Live disabled</p>
        </div>
      </div>

      <select
        aria-label="Filter by payment status"
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        className="px-3 py-2 rounded-xl bg-card border border-border text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <option value="all">All statuses</option>
        <option value="captured">Captured</option>
        <option value="authorized">Authorized</option>
        <option value="provider_order_created">Pending</option>
        <option value="failed">Failed</option>
        <option value="expired">Expired</option>
        <option value="reconciliation_required">Reconciliation required</option>
        <option value="refund_pending">Refund pending</option>
        <option value="partially_refunded">Partially refunded</option>
        <option value="refunded">Refunded</option>
      </select>

      {query.isLoading ? (
        <LoadingState label="Loading payment records…" />
      ) : query.isError ? (
        <ErrorState
          title="Unable to load payments"
          description={(query.error as Error)?.message || "Please retry."}
          onRetry={() => void query.refetch()}
        />
      ) : items.length === 0 ? (
        <AdminEmptyState title="No test payment attempts" description="Razorpay Test Mode payment attempts will appear here." />
      ) : (
        <div className="surface-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="p-4">Order</th>
                <th className="p-4">Amount</th>
                <th className="p-4">Mode</th>
                <th className="p-4">Payment State</th>
                <th className="p-4">Reservation</th>
                <th className="p-4">Refund</th>
                <th className="p-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {items.map((p) => (
                <tr key={p.paymentId}>
                  <td className="p-4 font-mono text-xs text-primary whitespace-nowrap">{p.orderNumber || "—"}</td>
                  <td className="p-4 text-foreground numeric-tabular whitespace-nowrap">₹{p.amount} {p.currency}</td>
                  <td className="p-4">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-primary/15 text-primary border border-primary/30">
                      {p.mode} (sim)
                    </span>
                  </td>
                  <td className="p-4"><StatusBadge status={p.status} /></td>
                  <td className="p-4 text-xs text-muted-foreground capitalize">{p.reservationStatus || "—"}</td>
                  <td className="p-4 text-xs text-muted-foreground capitalize">{p.refundStatus}</td>
                  <td className="p-4 text-right">
                    <button
                      type="button"
                      disabled={reconcilingId === p.paymentId}
                      onClick={() => void handleReconcile(p.paymentId)}
                      className="px-3 py-1 rounded-lg bg-secondary border border-border text-[11px] text-foreground hover:border-primary/50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {reconcilingId === p.paymentId ? "Reconciling…" : "Reconcile"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default Payments;
