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
import { PageHeading, LoadingState, ErrorState } from "@/components/design-system/FeedbackStates";

const COLORS = [
  "hsl(var(--chart-1))",
  "hsl(var(--chart-2))",
  "hsl(var(--chart-3))",
  "hsl(var(--chart-4))",
  "hsl(var(--chart-5))",
  "hsl(var(--sage))",
];

const TOOLTIP_STYLE = {
  background: "hsl(var(--card))",
  border: "1px solid hsl(var(--border))",
  color: "hsl(var(--foreground))",
};

const Analytics = () => {
  const [range, setRange] = useState("30d");
  const query = useAdminAnalytics({ range });

  if (query.isLoading) {
    return <LoadingState label="Loading analytics…" />;
  }
  if (query.isError || !query.data) {
    return (
      <ErrorState
        title="Unable to load analytics"
        description={(query.error as Error)?.message || "Try again."}
        onRetry={() => void query.refetch()}
      />
    );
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
      <PageHeading
        title="Analytics"
        description="MongoDB aggregations from order snapshots. Demo activity and simulated payments are isolated from verified real revenue."
        action={<DateRangeFilter value={range} onChange={setRange} />}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Verified Revenue" value={`₹${safeNum(summary.verifiedRevenue).toFixed(0)}`} tone="success" />
        <StatCard label="Avg Verified Order" value={`₹${safeNum(summary.averageVerifiedOrderValue).toFixed(0)}`} />
        <StatCard label="Demo Orders" value={safeNum(summary.demoOrders)} tone="warning" />
        <StatCard label="Demo Order Value" value={`₹${safeNum(summary.demoOrderValue).toFixed(0)}`} sublabel="NOT real revenue" tone="warning" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="surface-card p-5 space-y-3 min-w-0" aria-label="Order volume trend chart">
          <h2 className="font-serif text-lg text-foreground">Order Volume Trend</h2>
          {dailyTrends.length === 0 ? (
            <p className="text-xs text-muted-foreground py-12 text-center">No orders in this period.</p>
          ) : (
            <div className="w-full h-[240px] min-h-[240px] min-w-0" role="img" aria-label="Line chart of demo and total orders over time">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={dailyTrends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="date" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                  <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Line type="monotone" dataKey="demoOrders" name="Demo Orders" stroke="hsl(var(--warning))" strokeWidth={2} isAnimationActive={false} />
                  <Line type="monotone" dataKey="totalOrders" name="Total Orders" stroke="hsl(var(--primary))" strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="surface-card p-5 space-y-3 min-w-0" aria-label="Category units sold chart">
          <h2 className="font-serif text-lg text-foreground">Category Units Sold</h2>
          {categoryPerformance.length === 0 ? (
            <p className="text-xs text-muted-foreground py-12 text-center">No category data in this period.</p>
          ) : (
            <div className="w-full h-[240px] min-h-[240px] min-w-0" role="img" aria-label="Bar chart of units sold by category">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryPerformance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="category" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                  <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="unitsSold" name="Units Sold" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="surface-card p-5 space-y-3 min-w-0" aria-label="Orders by status chart">
          <h2 className="font-serif text-lg text-foreground">Orders by Status</h2>
          {ordersByStatus.length === 0 ? (
            <p className="text-xs text-muted-foreground py-12 text-center">No status data in this period.</p>
          ) : (
            <div className="w-full h-[240px] min-h-[240px] min-w-0" role="img" aria-label="Donut chart of order counts by fulfillment status">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={ordersByStatus} dataKey="count" nameKey="status" cx="50%" cy="50%" innerRadius={50} outerRadius={85} isAnimationActive={false}>
                    {ordersByStatus.map((entry, idx) => (
                      <Cell key={entry.status} fill={COLORS[idx % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="surface-card p-5 space-y-4">
          <h2 className="font-serif text-lg text-foreground">Inventory Availability (Demo Pool)</h2>
          <div className="grid grid-cols-3 gap-3 text-center pt-6">
            <div className="bg-secondary border border-border/60 rounded-xl p-4">
              <p className="text-2xl font-serif text-success numeric-tabular">{inventoryOverview.inStock}</p>
              <p className="text-xs text-muted-foreground mt-1">In Stock</p>
            </div>
            <div className="bg-secondary border border-border/60 rounded-xl p-4">
              <p className="text-2xl font-serif text-warning numeric-tabular">{inventoryOverview.lowStock}</p>
              <p className="text-xs text-muted-foreground mt-1">Low Stock</p>
            </div>
            <div className="bg-secondary border border-border/60 rounded-xl p-4">
              <p className="text-2xl font-serif text-destructive numeric-tabular">{inventoryOverview.outOfStock}</p>
              <p className="text-xs text-muted-foreground mt-1">Out of Stock</p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default Analytics;
