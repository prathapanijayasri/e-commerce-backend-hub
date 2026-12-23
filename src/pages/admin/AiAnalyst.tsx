import { useEffect, useRef, useState } from "react";
import { Bot, Download, Send, AlertTriangle, Sparkles } from "lucide-react";
import { toast } from "sonner";
import {
  useAnalystChatMutation,
  downloadAnalyticsCsv,
  type AnalystDatePreset,
  type AnalystChatResponse,
} from "@/hooks/useBusinessAnalyst";
import { useAdminDashboard } from "@/hooks/useAdmin";
import { getAdminAccountKey } from "@/hooks/useAdminApi";
import AnalystChart from "@/components/admin/AnalystChart";

const SUGGESTED_QUESTIONS = [
  "How is my coffee shop performing?",
  "What are my top five products?",
  "Which products are low in demo stock?",
  "Compare this week with last week.",
  "What are the busiest ordering hours?",
  "Which products are frequently ordered together?",
  "How many customers are returning?",
  "Which category performs best?",
  "Are order cancellations increasing?",
  "How long does order preparation take?",
  "Give me a business performance report.",
];

const EXPORT_OPTIONS = [
  { id: "business_overview", label: "Business Overview CSV" },
  { id: "order_trends", label: "Order Trends CSV" },
  { id: "product_performance", label: "Top Products CSV" },
  { id: "category_performance", label: "Categories CSV" },
  { id: "inventory_insights", label: "Inventory CSV" },
  { id: "customer_insights", label: "Customer Aggregates CSV" },
  { id: "fulfillment_insights", label: "Fulfillment CSV" },
  { id: "cancellation_insights", label: "Cancellations CSV" },
];

interface ConversationEntry {
  id: string;
  question: string;
  response: AnalystChatResponse;
}

const AiAnalyst = () => {
  const [preset, setPreset] = useState<AnalystDatePreset>("last_30d");
  const [input, setInput] = useState("");
  const [exportType, setExportType] = useState("business_overview");
  const [exporting, setExporting] = useState(false);
  const [entries, setEntries] = useState<ConversationEntry[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const dashboardRange = preset === "today" ? "today" : preset === "last_7d" ? "7d" : "30d";
  const accountKey = getAdminAccountKey();
  const snapshotQuery = useAdminDashboard({ range: dashboardRange });
  const chatMutation = useAnalystChatMutation();

  useEffect(() => {
    abortRef.current?.abort();
    setEntries([]);
    setInput("");
  }, [accountKey]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleSubmit = async (questionText?: string) => {
    const question = (questionText ?? input).trim();
    if (!question || chatMutation.isPending) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const history = entries.flatMap((e) => [
      { role: "user" as const, content: e.question },
      { role: "assistant" as const, content: e.response.summary },
    ]);

    try {
      const response = await chatMutation.mutateAsync({
        message: question,
        preset,
        history,
        signal: controller.signal,
      });
      setEntries((prev) => [
        ...prev,
        { id: `${Date.now()}-${prev.length}`, question, response },
      ]);
      if (!questionText) setInput("");
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
      toast.error((err as Error)?.message || "Failed to query AI Business Analyst.");
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await downloadAnalyticsCsv({ reportType: exportType, preset });
      toast.success("CSV report downloaded.");
    } catch (err) {
      toast.error((err as Error)?.message || "Could not export report.");
    } finally {
      setExporting(false);
    }
  };

  const latest = entries[entries.length - 1]?.response || null;
  const snap = snapshotQuery.data?.metrics;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-foreground flex items-center gap-2.5">
            <Bot className="text-primary" size={28} aria-hidden="true" /> AI Business Analyst
          </h1>
          <p className="text-xs text-muted-foreground mt-1 max-w-2xl">
            Explore your business performance through privacy-aware, read-only analytics grounded in MongoDB aggregations (Asia/Kolkata). Demo order value and simulated payments are never treated as real revenue.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select date range"
            value={preset}
            onChange={(e) => setPreset(e.target.value as AnalystDatePreset)}
            className="px-3 py-2 rounded-xl bg-card border border-border text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="last_7d">Last 7 days</option>
            <option value="last_30d">Last 30 days</option>
            <option value="this_week">This week</option>
            <option value="previous_week">Previous week</option>
            <option value="this_month">This month</option>
            <option value="previous_month">Previous month</option>
          </select>

          <select
            aria-label="Select CSV report type"
            value={exportType}
            onChange={(e) => setExportType(e.target.value)}
            className="px-3 py-2 rounded-xl bg-card border border-border text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {EXPORT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void handleExport()}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-secondary border border-border text-xs font-medium text-foreground hover:border-primary/50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Download size={14} aria-hidden="true" /> {exporting ? "Exporting…" : "Export CSV"}
          </button>
        </div>
      </div>

      {/* Business Snapshot */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card p-4">
          <p className="text-xs text-muted-foreground">Total Orders</p>
          <p className="text-2xl font-serif font-semibold text-foreground numeric-tabular mt-1">
            {snap?.totalOrders ?? 0}
          </p>
        </div>
        <div className="surface-card p-4">
          <p className="text-xs text-muted-foreground">Demo Orders</p>
          <p className="text-2xl font-serif font-semibold text-primary numeric-tabular mt-1">
            {snap?.demoOrders ?? 0}
          </p>
        </div>
        <div className="surface-card p-4">
          <p className="text-xs text-muted-foreground">Demo Order Value (NOT Revenue)</p>
          <p className="text-2xl font-serif font-semibold text-warning numeric-tabular mt-1">
            ₹{snap?.demoOrderValue ?? 0}
          </p>
        </div>
        <div className="surface-card p-4">
          <p className="text-xs text-muted-foreground">Low Demo Stock</p>
          <p className="text-2xl font-serif font-semibold text-foreground numeric-tabular mt-1">
            {snap?.lowStockProducts ?? 0}
          </p>
        </div>
      </div>

      {/* Suggested Questions (populate composer only — never auto-invoke Gemini) */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
          <Sparkles size={13} className="text-primary" aria-hidden="true" /> Suggested Questions (click to fill prompt)
        </p>
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={chatMutation.isPending}
              onClick={() => {
                setInput(q);
                inputRef.current?.focus();
              }}
              className="px-3 py-1.5 rounded-full bg-card border border-border text-xs text-foreground hover:border-primary/60 hover:bg-primary/10 transition-colors motion-reduce:transition-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Ask Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit();
        }}
        className="flex gap-2"
      >
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about orders, top products, demo stock, peak hours, or period comparisons…"
          aria-label="Ask AI Business Analyst"
          maxLength={600}
          className="flex-1 px-4 py-3 rounded-xl bg-card border border-border text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <button
          type="submit"
          disabled={chatMutation.isPending || !input.trim()}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Send size={15} aria-hidden="true" /> {chatMutation.isPending ? "Analyzing…" : "Ask"}
        </button>
      </form>

      {/* Conversation Area */}
      {entries.length === 0 ? (
        <div className="surface-card p-8 text-center space-y-2">
          <p className="font-serif text-lg text-foreground">Ready for read-only business analysis</p>
          <p className="text-sm text-muted-foreground max-w-xl mx-auto">
            Select a suggested question to populate the prompt box, then press Ask. All figures come from validated MongoDB aggregations with small-cohort customer privacy suppression applied.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {entries.map((entry) => (
            <div key={entry.id} className="surface-card border-primary/25 p-5 space-y-4">
              <div className="text-sm font-medium text-primary">Q: {entry.question}</div>

              {entry.response.fallbackUsed && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-warning/15 border border-warning/30 text-warning text-[11px]">
                  <AlertTriangle size={12} aria-hidden="true" /> Deterministic Fallback Summary
                </div>
              )}

              <p className="text-sm text-foreground whitespace-pre-line leading-relaxed">
                {entry.response.answer}
              </p>

              {/* Evidence Chips */}
              {entry.response.evidence.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {entry.response.evidence.map((ev) => (
                    <span
                      key={ev.id}
                      className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-secondary border border-border text-muted-foreground"
                    >
                      {ev.id}: {ev.tool} ({ev.dateRange})
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Latest Validated Artifacts */}
      {latest && (
        <div className="space-y-6">
          {latest.metrics.length > 0 && (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              {latest.metrics.map((m) => (
                <div key={`${m.id}-${m.evidenceId}`} className="surface-card p-3">
                  <p className="text-[11px] text-muted-foreground">{m.label}</p>
                  <p className="text-lg font-serif font-semibold text-primary numeric-tabular mt-0.5">
                    {m.value === null
                      ? "Unavailable"
                      : m.unit === "INR"
                      ? `₹${m.value}`
                      : `${m.value}`}
                  </p>
                  <p className="text-[10px] font-mono text-muted-foreground/80">{m.evidenceId}</p>
                </div>
              ))}
            </div>
          )}

          {latest.charts.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {latest.charts.map((spec) => (
                <AnalystChart key={spec.id} spec={spec} />
              ))}
            </div>
          )}

          {latest.recommendations.length > 0 && (
            <div className="surface-card p-5 space-y-3">
              <h3 className="font-serif text-lg text-foreground">Advisory Recommendations</h3>
              <div className="space-y-2.5">
                {latest.recommendations.map((rec, idx) => (
                  <div key={idx} className="bg-secondary/50 border border-border rounded-xl p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{rec.title}</span>
                      <span className="uppercase text-[10px] px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/30 shrink-0">
                        {rec.priority} · {rec.evidenceId}
                      </span>
                    </div>
                    <p className="text-muted-foreground">{rec.observation}</p>
                    <p className="text-[11px] text-muted-foreground/80">{rec.limitation}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {latest.limitations.length > 0 && (
            <div className="bg-secondary/40 border border-border rounded-xl p-4 space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Data Limitations</p>
              <ul className="list-disc list-inside text-xs text-muted-foreground space-y-1">
                {latest.limitations.map((lim, i) => (
                  <li key={i}>{lim}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AiAnalyst;
