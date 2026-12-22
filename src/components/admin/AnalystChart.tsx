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

const CHART_COLORS = ["#C8A96A", "#60A5FA", "#34D399", "#F59E0B", "#F87171"];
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
        Chart unavailable or unsupported for <strong>{spec.title}</strong>.
      </div>
    );
  }

  return (
    <div className="bg-card border border-gold/15 rounded-2xl p-4 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-medium text-cream">{spec.title}</h4>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-gold/15 text-gold border border-gold/30">
          {spec.evidenceId}
        </span>
      </div>
      <div className="h-56 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          {spec.type === "line" ? (
            <LineChart data={spec.data}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
              <XAxis dataKey={spec.xKey} tick={{ fill: "#a1a1aa", fontSize: 11 }} />
              <YAxis tick={{ fill: "#a1a1aa", fontSize: 11 }} />
              <Tooltip />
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
              >
                {spec.data.map((_, idx) => (
                  <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          ) : (
            <BarChart data={spec.data}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
              <XAxis dataKey={spec.xKey} tick={{ fill: "#a1a1aa", fontSize: 11 }} />
              <YAxis tick={{ fill: "#a1a1aa", fontSize: 11 }} />
              <Tooltip />
              <Legend />
              {spec.series.map((s, idx) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  fill={CHART_COLORS[idx % CHART_COLORS.length]}
                  radius={[4, 4, 0, 0]}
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
