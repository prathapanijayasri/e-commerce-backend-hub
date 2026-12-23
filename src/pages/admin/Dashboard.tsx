import { useState } from "react";
import { ShoppingBag, IndianRupee, Users, Coffee, AlertTriangle, PackageX } from "lucide-react";
import { useAdminDashboard } from "@/hooks/useAdmin";
import StatCard from "@/components/admin/StatCard";
import DateRangeFilter from "@/components/admin/DateRangeFilter";
import StatusBadge from "@/components/admin/StatusBadge";

import { PageHeading, ErrorState } from "@/components/design-system/FeedbackStates";

const Dashboard = () => {
  const [range, setRange] = useState("30d");
  const query = useAdminDashboard({ range });

  if (query.isLoading) {
    return (
      <div className="space-y-6" role="status" aria-live="polite" aria-label="Loading dashboard">
        <div className="h-9 bg-card border border-border rounded-xl w-56 motion-safe:animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 bg-card border border-border rounded-2xl motion-safe:animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <ErrorState
        title="Unable to load dashboard"
        description={(query.error as Error)?.message || "Please try again."}
        onRetry={() => void query.refetch()}
      />
    );
  }

  const { metrics, recentOrders, mostOrderedProducts, ordersByStatus, dateRange } = query.data;

  return (
    <div className="space-y-6">
      <PageHeading
        title="Business Overview"
        description={`Timezone: ${dateRange.timezone} · Demo order value and simulated payments are strictly separated from verified real revenue.`}
        action={<DateRangeFilter value={range} onChange={setRange} />}
      />

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Verified Revenue"
          value={`₹${metrics.verifiedRevenue.toFixed(0)}`}
          sublabel={`${metrics.verifiedPaidOrders} verified paid order(s)`}
          icon={IndianRupee}
          tone="success"
        />
        <StatCard
          label="Demo Order Value"
          value={`₹${metrics.demoOrderValue.toFixed(0)}`}
          sublabel={`${metrics.demoOrders} demo order(s) — NOT real revenue`}
          icon={ShoppingBag}
          tone="warning"
        />
        <StatCard
          label="Total Orders"
          value={metrics.totalOrders}
          sublabel={`${metrics.demoOrders} demo · ${metrics.legacyOrders ?? 0} legacy · ${metrics.verifiedPaidOrders} paid`}
          icon={ShoppingBag}
        />
        <StatCard
          label="Total Customers"
          value={metrics.totalCustomers}
          sublabel="Registered non-admin accounts"
          icon={Users}
          tone="gold"
        />
        <StatCard
          label="Active Products"
          value={metrics.activeCanonicalProducts}
          sublabel={`${metrics.archivedProducts} archived`}
          icon={Coffee}
        />
        <StatCard
          label="Low Stock (Demo)"
          value={metrics.lowStockProducts}
          sublabel="At or below threshold"
          icon={AlertTriangle}
          tone={metrics.lowStockProducts > 0 ? "warning" : "default"}
        />
        <StatCard
          label="Out of Stock (Demo)"
          value={metrics.outOfStockProducts}
          sublabel="Active items with 0 stock"
          icon={PackageX}
          tone={metrics.outOfStockProducts > 0 ? "danger" : "default"}
        />
        <StatCard
          label="Verified Paid Orders"
          value={metrics.verifiedPaidOrders}
          sublabel="Production Razorpay disabled"
          icon={IndianRupee}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Orders */}
        <section className="lg:col-span-2 surface-card p-5 space-y-4" aria-labelledby="recent-orders-heading">
          <h2 id="recent-orders-heading" className="font-serif text-xl text-foreground">
            Recent Orders
          </h2>
          {recentOrders.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              No orders in this date range.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="py-2 pr-3">Order</th>
                    <th className="py-2 pr-3">Customer</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Payment</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {recentOrders.map((order) => (
                    <tr key={order._id}>
                      <td className="py-2.5 pr-3 font-mono text-xs text-primary whitespace-nowrap">
                        {order.orderNumber}
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-foreground">
                        {order.customer?.name || "Unknown"}
                      </td>
                      <td className="py-2.5 pr-3">
                        <StatusBadge status={order.status} />
                      </td>
                      <td className="py-2.5 pr-3">
                        <StatusBadge status={order.paymentStatus} />
                      </td>
                      <td className="py-2.5 text-right font-medium text-foreground numeric-tabular whitespace-nowrap">
                        ₹{order.total}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Status & Top Products */}
        <div className="space-y-6">
          <section className="surface-card p-5 space-y-3" aria-labelledby="orders-status-heading">
            <h2 id="orders-status-heading" className="font-serif text-lg text-foreground">
              Orders by Status
            </h2>
            {ordersByStatus.length === 0 ? (
              <p className="text-xs text-muted-foreground">No orders yet.</p>
            ) : (
              <ul className="space-y-2">
                {ordersByStatus.map((row) => (
                  <li key={row.status} className="flex items-center justify-between text-sm">
                    <StatusBadge status={row.status} />
                    <span className="font-semibold text-foreground numeric-tabular">{row.count}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="surface-card p-5 space-y-3" aria-labelledby="top-drinks-heading">
            <h2 id="top-drinks-heading" className="font-serif text-lg text-foreground">
              Most Ordered Drinks
            </h2>
            {mostOrderedProducts.length === 0 ? (
              <p className="text-xs text-muted-foreground">No ordered items in range.</p>
            ) : (
              <ul className="space-y-2">
                {mostOrderedProducts.map((item) => (
                  <li key={item.productCode} className="flex items-center justify-between text-xs gap-2">
                    <span className="text-foreground truncate">{item.name}</span>
                    <span className="text-primary font-semibold numeric-tabular shrink-0">
                      {item.quantity} sold
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
