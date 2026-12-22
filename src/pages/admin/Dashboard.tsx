import { useState } from "react";
import { ShoppingBag, IndianRupee, Users, Coffee, AlertTriangle, PackageX } from "lucide-react";
import { useAdminDashboard } from "@/hooks/useAdmin";
import StatCard from "@/components/admin/StatCard";
import DateRangeFilter from "@/components/admin/DateRangeFilter";
import StatusBadge from "@/components/admin/StatusBadge";
import AdminEmptyState from "@/components/admin/AdminEmptyState";

const Dashboard = () => {
  const [range, setRange] = useState("30d");
  const query = useAdminDashboard({ range });

  if (query.isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-8 bg-card rounded-xl w-48 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 bg-card rounded-2xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <AdminEmptyState
        title="Unable to load dashboard"
        description={(query.error as Error)?.message || "Please try again."}
        action={
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="px-4 py-2 rounded-xl bg-gold text-primary-foreground text-xs font-semibold"
          >
            Retry
          </button>
        }
      />
    );
  }

  const { metrics, recentOrders, mostOrderedProducts, ordersByStatus, dateRange } = query.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-gold">Business Overview</h1>
          <p className="text-xs text-muted-foreground mt-1">
            Timezone: {dateRange.timezone} · Demo orders are strictly excluded from verified revenue.
          </p>
        </div>
        <DateRangeFilter value={range} onChange={setRange} />
      </div>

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
          sublabel="Real payment gateway not yet enabled"
          icon={IndianRupee}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Orders */}
        <div className="lg:col-span-2 bg-card border border-gold/15 rounded-2xl p-5 space-y-4">
          <h2 className="font-serif text-xl text-cream">Recent Orders</h2>
          {recentOrders.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">No orders in this date range.</p>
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
                      <td className="py-2.5 pr-3 font-mono text-xs text-gold">{order.orderNumber}</td>
                      <td className="py-2.5 pr-3 text-xs text-cream">{order.customer?.name || "Unknown"}</td>
                      <td className="py-2.5 pr-3"><StatusBadge status={order.status} /></td>
                      <td className="py-2.5 pr-3"><StatusBadge status={order.paymentStatus} /></td>
                      <td className="py-2.5 text-right font-medium text-cream">₹{order.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Status & Top Products */}
        <div className="space-y-6">
          <div className="bg-card border border-gold/15 rounded-2xl p-5 space-y-3">
            <h2 className="font-serif text-lg text-cream">Orders by Status</h2>
            {ordersByStatus.length === 0 ? (
              <p className="text-xs text-muted-foreground">No orders yet.</p>
            ) : (
              <ul className="space-y-2">
                {ordersByStatus.map((row) => (
                  <li key={row.status} className="flex items-center justify-between text-sm">
                    <StatusBadge status={row.status} />
                    <span className="font-semibold text-cream">{row.count}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-card border border-gold/15 rounded-2xl p-5 space-y-3">
            <h2 className="font-serif text-lg text-cream">Most Ordered Drinks</h2>
            {mostOrderedProducts.length === 0 ? (
              <p className="text-xs text-muted-foreground">No ordered items in range.</p>
            ) : (
              <ul className="space-y-2">
                {mostOrderedProducts.map((item) => (
                  <li key={item.productCode} className="flex items-center justify-between text-xs gap-2">
                    <span className="text-cream truncate">{item.name}</span>
                    <span className="text-gold font-semibold shrink-0">{item.quantity} sold</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
