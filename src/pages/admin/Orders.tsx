import { useEffect, useState } from "react";
import { RefreshCw, Eye, X } from "lucide-react";
import { toast } from "sonner";
import { useAdminOrders, useAdminUpdateOrderStatus, AdminOrderItem } from "@/hooks/useAdmin";
import StatusBadge from "@/components/admin/StatusBadge";
import AdminEmptyState from "@/components/admin/AdminEmptyState";
import { PageHeading, LoadingState, ErrorState } from "@/components/design-system/FeedbackStates";

const Orders = () => {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [orderType, setOrderType] = useState("all");
  const [selectedOrder, setSelectedOrder] = useState<AdminOrderItem | null>(null);
  const ordersQuery = useAdminOrders({ search, status, orderType, limit: 50 });
  const updateStatusMutation = useAdminUpdateOrderStatus();

  useEffect(() => {
    if (!selectedOrder) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedOrder(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedOrder]);

  const handleTransition = async (order: AdminOrderItem, nextStatus: string) => {
    try {
      const updated = await updateStatusMutation.mutateAsync({
        id: order._id,
        status: nextStatus,
        note: `Updated to ${nextStatus} via admin portal`,
        expectedStatusVersion: order.statusVersion,
      });
      if (selectedOrder?._id === order._id) {
        setSelectedOrder(updated);
      }
      toast.success(`Order updated to ${nextStatus.replace(/_/g, " ")}.`);
    } catch (err) {
      const statusCode = (err as { status?: number })?.status;
      if (statusCode === 409) {
        void ordersQuery.refetch();
      }
      toast.error((err as Error).message || "Could not update order status.");
    }
  };

  const items = ordersQuery.data?.items || [];
  const totalCount = ordersQuery.data?.pagination?.total ?? items.length;

  return (
    <div className="space-y-6">
      <PageHeading
        title="Orders"
        description={`Showing ${items.length} of ${totalCount} order(s). Legacy orders are displayed honestly and protected from unsafe status changes.`}
        action={
          <button
            type="button"
            onClick={() => void ordersQuery.refetch()}
            disabled={ordersQuery.isFetching}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-secondary border border-border text-xs font-medium text-foreground hover:border-primary/50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <RefreshCw size={14} className={ordersQuery.isFetching ? "animate-spin" : ""} aria-hidden="true" />
            Refresh Orders
          </button>
        }
      />

      <div className="flex flex-wrap gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search order number or item…"
          aria-label="Search orders"
          className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-card border border-border text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <select
          aria-label="Filter by fulfillment status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3 py-2 rounded-xl bg-card border border-border text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="all">All statuses</option>
          <option value="placed">Placed</option>
          <option value="confirmed">Confirmed</option>
          <option value="preparing">Preparing</option>
          <option value="ready_for_pickup">Ready for pickup</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
          <option value="legacy_unknown">Legacy (unrecorded status)</option>
        </select>
        <select
          aria-label="Filter by order type"
          value={orderType}
          onChange={(e) => setOrderType(e.target.value)}
          className="px-3 py-2 rounded-xl bg-card border border-border text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="all">All orders (Demo, Legacy &amp; Paid)</option>
          <option value="demo">Demo only</option>
          <option value="legacy">Legacy only</option>
          <option value="paid">Verified Paid only</option>
        </select>
      </div>

      {ordersQuery.isLoading ? (
        <LoadingState label="Loading orders…" />
      ) : ordersQuery.isError ? (
        <ErrorState
          title="Unable to load orders"
          description={(ordersQuery.error as Error)?.message || "Please retry."}
          onRetry={() => void ordersQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <AdminEmptyState title="No orders found" description="No orders match the current filters." />
      ) : (
        <div className="surface-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="p-4">Order #</th>
                <th className="p-4">Customer</th>
                <th className="p-4">Date</th>
                <th className="p-4">Items</th>
                <th className="p-4">Total</th>
                <th className="p-4">Type / Payment</th>
                <th className="p-4">Fulfillment</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {items.map((o) => (
                <tr key={o._id}>
                  <td className="p-4 font-mono text-xs text-primary whitespace-nowrap">{o.orderNumber}</td>
                  <td className="p-4 text-xs text-foreground">
                    <div>{o.customer?.name || "Unknown"}</div>
                    <div className="text-muted-foreground">{o.customer?.email || ""}</div>
                  </td>
                  <td className="p-4 text-xs text-muted-foreground whitespace-nowrap">
                    {o.createdAt ? new Date(o.createdAt).toLocaleString() : "—"}
                  </td>
                  <td className="p-4 text-xs text-foreground numeric-tabular">
                    {o.itemCount ?? o.items.reduce((sum, i) => sum + (i.quantity || 0), 0)} item(s)
                  </td>
                  <td className="p-4 font-medium text-foreground numeric-tabular whitespace-nowrap">₹{o.total}</td>
                  <td className="p-4"><StatusBadge status={o.paymentStatus} /></td>
                  <td className="p-4"><StatusBadge status={o.status} /></td>
                  <td className="p-4 text-right">
                    <div className="inline-flex flex-wrap gap-1.5 justify-end">
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(o)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-secondary text-foreground text-[11px] border border-border hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Eye size={12} aria-hidden="true" /> Details
                      </button>
                      {o.allowedNextStatuses.map((next) => (
                        <button
                          key={next}
                          type="button"
                          disabled={updateStatusMutation.isPending}
                          onClick={() => void handleTransition(o, next)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium capitalize disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            next === "cancelled"
                              ? "bg-destructive/15 text-destructive border border-destructive/30"
                              : "bg-primary/15 text-primary border border-primary/30"
                          }`}
                        >
                          {next.replace(/_/g, " ")}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Order Details Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-espresso/80 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Order details"
        >
          <div className="surface-card border-primary/35 p-6 max-w-lg w-full max-h-[85vh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-serif text-xl text-primary">{selectedOrder.orderNumber}</h2>
                <p className="text-xs text-muted-foreground">
                  {selectedOrder.createdAt ? new Date(selectedOrder.createdAt).toLocaleString() : "Date unavailable"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Close order details"
                className="text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg p-1"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <StatusBadge status={selectedOrder.orderType || (selectedOrder.isLegacyOrder ? "legacy" : "demo")} />
              <StatusBadge status={selectedOrder.paymentStatus} />
              <StatusBadge status={selectedOrder.status} />
            </div>

            {selectedOrder.customer && (
              <div className="text-xs bg-secondary rounded-xl p-3 border border-border/60">
                <p className="text-muted-foreground">Customer</p>
                <p className="text-foreground font-medium">{selectedOrder.customer.name}</p>
                <p className="text-muted-foreground">{selectedOrder.customer.email}</p>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Historical Items</p>
              <ul className="divide-y divide-border/50 text-xs">
                {selectedOrder.items.map((item, idx) => (
                  <li key={`${item.id}-${idx}`} className="py-2 flex items-center justify-between gap-2">
                    <span className="text-foreground">{item.quantity}× {item.name} (₹{item.price} each)</span>
                    <span className="text-primary font-semibold numeric-tabular">₹{item.lineTotal ?? item.price * item.quantity}</span>
                  </li>
                ))}
              </ul>
              <div className="border-t border-border pt-2 flex justify-between text-sm font-semibold">
                <span className="text-foreground">Recorded Total</span>
                <span className="text-primary numeric-tabular">₹{selectedOrder.total}</span>
              </div>
            </div>

            {selectedOrder.statusHistory.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Status History</p>
                <ul className="space-y-1 text-xs text-muted-foreground">
                  {selectedOrder.statusHistory.map((h, i) => (
                    <li key={i} className="flex justify-between gap-2">
                      <span className="text-foreground capitalize">{String(h.status).replace(/_/g, " ")}</span>
                      <span>{h.changedAt ? new Date(h.changedAt).toLocaleString() : ""}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {selectedOrder.isLegacyOrder && (
              <p className="text-[11px] text-soft-beige bg-secondary border border-border rounded-xl p-3">
                This is a pre-Phase-2 legacy order without recorded payment or fulfillment status. Automatic status changes and stock restocking are disabled to preserve data integrity.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Orders;
