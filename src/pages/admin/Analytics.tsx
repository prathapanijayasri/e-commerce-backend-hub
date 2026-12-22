import { useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { useAdminAnalytics } from "@/hooks/useAdmin";
import DateRangeFilter from "@/components/admin/DateRangeFilter";
import StatCard from "@/components/admin/StatCard";
import AdminEmptyState from "@/components/admin/AdminEmptyState";

const COLORS = ["#d4af37", "#10b981", "#f59e0b", "#60a5fa", "#ef4444", "#a78bfa"];

const Analytics = () => {
  const [range, setRange] = useState("30d");
  const query = useAdminAnalytics({ range });

  if (query.isLoading) {
    return <div className="h-64 bg-card rounded-2xl animate-pulse" />;
  }
  if (query.isError || !query.data) {
    return <AdminEmptyState title="Unable to load analytics" description={(query.error as Error)?.message || "Try again."} />;
  }

  const safeNum = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const { summary, inventoryOverview } = query.data;
  const dailyTrends = (query.data.dailyTrends || []).map((d) => ({
    ...d,
    demoOrders: safeNum(d.demoOrders),
    totalOrders: safeNum(d.totalOrders),
    verifiedRevenue: safeNum(d.verifiedRevenue),
    demoOrderValue: safeNum(d.demoOrderValue),
  }));
  const categoryPerformance = (query.data.categoryPerformance || []).map((c) => ({
    ...c,
    unitsSold: safeNum(c.unitsSold),
  }));
  const ordersByStatus = (query.data.ordersByStatus || []).map((s) => ({
    ...s,
    count: safeNum(s.count),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-gold">Analytics</h1>
          <p className="text-xs text-muted-foreground mt-1">
            MongoDB aggregations from order snapshots. Demo activity is isolated from verified revenue.
          </p>
        </div>
        <DateRangeFilter value={range} onChange={setRange} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Verified Revenue" value={`₹${safeNum(summary.verifiedRevenue).toFixed(0)}`} tone="success" />
        <StatCard label="Avg Verified Order" value={`₹${safeNum(summary.averageVerifiedOrderValue).toFixed(0)}`} />
        <StatCard label="Demo Orders" value={safeNum(summary.demoOrders)} tone="warning" />
        <StatCard label="Demo Order Value" value={`₹${safeNum(summary.demoOrderValue).toFixed(0)}`} tone="warning" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-card border border-gold/15 rounded-2xl p-5 space-y-3 min-w-0">
          <h2 className="font-serif text-lg text-cream">Order Volume Trend</h2>
          {dailyTrends.length === 0 ? (
            <p className="text-xs text-muted-foreground py-12 text-center">No orders in this period.</p>
          ) : (
            <div className="w-full h-[240px] min-h-[240px] min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={dailyTrends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                  <XAxis dataKey="date" tick={{ fill: "#aaa", fontSize: 11 }} />
                  <YAxis tick={{ fill: "#aaa", fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: "#1b1411", border: "1px solid #d4af37" }} />
                  <Line type="monotone" dataKey="demoOrders" name="Demo Orders" stroke="#f59e0b" strokeWidth={2} />
                  <Line type="monotone" dataKey="totalOrders" name="Total Orders" stroke="#d4af37" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-card border border-gold/15 rounded-2xl p-5 space-y-3 min-w-0">
          <h2 className="font-serif text-lg text-cream">Category Units Sold</h2>
          {categoryPerformance.length === 0 ? (
            <p className="text-xs text-muted-foreground py-12 text-center">No category data in this period.</p>
          ) : (
            <div className="w-full h-[240px] min-h-[240px] min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryPerformance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                  <XAxis dataKey="category" tick={{ fill: "#aaa", fontSize: 11 }} />
                  <YAxis tick={{ fill: "#aaa", fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: "#1b1411", border: "1px solid #d4af37" }} />
                  <Bar dataKey="unitsSold" name="Units Sold" fill="#d4af37" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-card border border-gold/15 rounded-2xl p-5 space-y-3 min-w-0">
          <h2 className="font-serif text-lg text-cream">Orders by Status</h2>
          {ordersByStatus.length === 0 ? (
            <p className="text-xs text-muted-foreground py-12 text-center">No status data in this period.</p>
          ) : (
            <div className="w-full h-[240px] min-h-[240px] min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={ordersByStatus} dataKey="count" nameKey="status" cx="50%" cy="50%" innerRadius={50} outerRadius={85}>
                    {ordersByStatus.map((entry, idx) => (
                      <Cell key={entry.status} fill={COLORS[idx % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: "#1b1411", border: "1px solid #d4af37" }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-card border border-gold/15 rounded-2xl p-5 space-y-4">
          <h2 className="font-serif text-lg text-cream">Inventory Availability (Demo Pool)</h2>
          <div className="grid grid-cols-3 gap-3 text-center pt-6">
            <div className="bg-secondary rounded-xl p-4">
              <p className="text-2xl font-serif text-emerald-400">{inventoryOverview.inStock}</p>
              <p className="text-xs text-muted-foreground mt-1">In Stock</p>
            </div>
            <div className="bg-secondary rounded-xl p-4">
              <p className="text-2xl font-serif text-amber-300">{inventoryOverview.lowStock}</p>
              <p className="text-xs text-muted-foreground mt-1">Low Stock</p>
            </div>
            <div className="bg-secondary rounded-xl p-4">
              <p className="text-2xl font-serif text-destructive">{inventoryOverview.outOfStock}</p>
              <p className="text-xs text-muted-foreground mt-1">Out of Stock</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Analytics;
