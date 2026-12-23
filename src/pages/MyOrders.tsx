import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { Link, useNavigate } from "react-router-dom";
import { API_BASE_URL } from "@/config";
import { EmptyState, ErrorState, LoadingState, PageHeading } from "@/components/design-system/FeedbackStates";
import StatusBadge from "@/components/admin/StatusBadge";

interface OrderItemRecord {
  id?: string;
  name: string;
  quantity: number;
  price: number;
}

interface OrderRecord {
  _id: string;
  orderNumber?: string;
  status?: string;
  items: OrderItemRecord[];
  total: number;
  paymentStatus?:
    | "demo_unpaid"
    | "pending"
    | "paid"
    | "test_paid"
    | "test_refund_pending"
    | "test_partially_refunded"
    | "test_refunded"
    | "failed";
  paymentId?: string | null;
  createdAt: string;
}

const MyOrders = () => {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const navigate = useNavigate();

  const fetchOrders = useCallback(async (token: string) => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/orders/my-orders`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = (await response.json()) as OrderRecord[] | { message?: string };

      if (response.status === 401) {
        localStorage.removeItem("token");
        toast.error("Session expired. Please login again.");
        navigate("/auth");
        return;
      }

      if (!response.ok) {
        const msg = !Array.isArray(data) && data.message ? data.message : "Failed to fetch orders";
        throw new Error(msg);
      }

      setOrders(Array.isArray(data) ? data : []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to fetch orders";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Please login first");
      navigate("/auth");
      return;
    }
    void fetchOrders(token);
  }, [navigate, fetchOrders]);

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-10 md:py-14 focus:outline-none">
      <div className="max-w-4xl mx-auto space-y-8">
        <PageHeading
          title="My Orders"
          description="Review your demo orders, simulated Test Mode orders, and live fulfillment status."
          action={
            <Link
              to="/"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-border text-sm text-foreground hover:bg-secondary transition-colors"
            >
              <ArrowLeft size={15} aria-hidden="true" />
              Back to Home
            </Link>
          }
        />

        {loading ? (
          <LoadingState label="Loading your orders…" />
        ) : errorMsg ? (
          <ErrorState
            title="Unable to load orders"
            description={errorMsg}
            onRetry={() => {
              const token = localStorage.getItem("token");
              if (token) void fetchOrders(token);
            }}
          />
        ) : orders.length === 0 ? (
          <EmptyState
            title="No orders yet"
            description="When you place a demo or simulated Test Mode order, it will appear here."
            action={
              <Link
                to="/"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90"
              >
                <ShoppingBag size={15} aria-hidden="true" />
                Explore Menu
              </Link>
            }
          />
        ) : (
          <div className="space-y-5">
            {orders.map((order) => (
              <article key={order._id} className="surface-card p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                      Order
                    </p>
                    <h2 className="font-mono text-sm sm:text-base font-semibold text-primary break-all">
                      {order.orderNumber || order._id}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {new Date(order.createdAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="sm:text-right space-y-2">
                    <p className="text-2xl font-semibold text-warm-cream numeric-tabular">
                      ₹{order.total}
                    </p>
                    <div className="flex flex-wrap sm:justify-end gap-2">
                      {order.status && <StatusBadge status={order.status} />}
                      <StatusBadge status={order.paymentStatus || "legacy_unverified"} />
                    </div>
                  </div>
                </div>

                <ul className="border-t border-border/70 pt-4 space-y-2 text-sm">
                  {order.items.map((item, index) => (
                    <li key={item.id || index} className="flex justify-between text-foreground">
                      <span>
                        {item.name} × <span className="numeric-tabular">{item.quantity}</span>
                      </span>
                      <span className="text-muted-foreground numeric-tabular">
                        ₹{item.price * item.quantity}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="border-t border-border/70 pt-4 flex flex-wrap items-center justify-end gap-2.5">
                  {order.paymentId && (
                    <Link
                      to={`/payment/status/${order.paymentId}`}
                      className="px-4 py-2 rounded-full border border-border text-xs font-medium text-foreground hover:bg-secondary transition-colors"
                    >
                      Payment Status
                    </Link>
                  )}
                  <Link
                    to={`/orders/${order._id}/track`}
                    className="px-4 py-2 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity"
                  >
                    {order.status ? "Track Order" : "View Details"}
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
};

export default MyOrders;
