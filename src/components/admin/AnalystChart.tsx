import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from "recharts";
import type { AnalystChartSpec } from "@/hooks/useBusinessAnalyst";

const CHART_COLORS = [
  "hsl(var(--chart-1))",
  "hsl(var(--chart-2))",
  "hsl(var(--chart-3))",
  "hsl(var(--chart-4))",
  "hsl(var(--chart-5))",
];
const ALLOWED_TYPES = new Set(["line", "bar", "pie", "grouped_bar"]);

function hasFiniteData(spec: AnalystChartSpec): boolean {
  if (!ALLOWED_TYPES.has(spec.type) || !Array.isArray(spec.data) || spec.data.length === 0) {
    return false;
  }
  if (!Array.isArray(spec.series) || spec.series.length === 0) {
    return false;
  }
  return spec.data.every((row) =>
    spec.series.every((s) => {
      const val = row[s.key];
      return typeof val === "number" && Number.isFinite(val);
    })
  );
}

const AnalystChart = ({ spec }: { spec: AnalystChartSpec }) => {
  if (!hasFiniteData(spec)) {
    return (
      <div className="bg-secondary/40 border border-border rounded-xl p-4 text-xs text-muted-foreground">
        Chart unavailable or unsupported for <strong>{spec.title}</strong> (missing or privacy-restricted values).
      </div>
    );
  }

  return (
    <div
      className="surface-card p-4 space-y-2"
      role="img"
      aria-label={`${spec.title} (${spec.type} chart, evidence ${spec.evidenceId})`}
    >
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-medium text-foreground">{spec.title}</h4>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/30 shrink-0">
          {spec.evidenceId}
        </span>
      </div>
      <div className="h-56 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          {spec.type === "line" ? (
            <LineChart data={spec.data}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey={spec.xKey} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
              <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  background: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  color: "hsl(var(--foreground))",
                }}
              />
              <Legend />
              {spec.series.map((s, idx) => (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={CHART_COLORS[idx % CHART_COLORS.length]}
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          ) : spec.type === "pie" ? (
            <PieChart>
              <Pie
                data={spec.data}
                dataKey={spec.series[0].key}
                nameKey={spec.xKey}
                cx="50%"
                cy="50%"
                innerRadius={45}
                outerRadius={80}
                isAnimationActive={false}
              >
                {spec.data.map((_, idx) => (
                  <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  background: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  color: "hsl(var(--foreground))",
                }}
              />
              <Legend />
            </PieChart>
          ) : (
            <BarChart data={spec.data}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey={spec.xKey} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
              <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  background: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  color: "hsl(var(--foreground))",
                }}
              />
              <Legend />
              {spec.series.map((s, idx) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  fill={CHART_COLORS[idx % CHART_COLORS.length]}
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default AnalystChart;
