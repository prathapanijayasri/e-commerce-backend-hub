import { useMutation, useQuery } from "@tanstack/react-query";
import { API_BASE_URL } from "@/config";
import { adminFetch, getAdminAccountKey } from "./useAdminApi";

export type AnalystDatePreset =
  | "today"
  | "yesterday"
  | "last_7d"
  | "last_30d"
  | "this_week"
  | "previous_week"
  | "this_month"
  | "previous_month";

export interface AnalystMetric {
  id: string;
  label: string;
  value: number | null;
  unit: string;
  evidenceId: string;
}

export interface AnalystChartSpec {
  id: string;
  type: "line" | "bar" | "pie" | "grouped_bar";
  title: string;
  xKey: string;
  series: Array<{ key: string; label: string }>;
  data: Array<Record<string, string | number>>;
  evidenceId: string;
}

export interface AnalystRecommendation {
  title: string;
  observation: string;
  evidenceId: string;
  priority: "high" | "medium" | "low";
  limitation: string;
}

export interface AnalystEvidence {
  id: string;
  tool: string;
  dateRange: string;
  generatedAt: string;
  durationMs: number;
}

export interface AnalystChatResponse {
  answer: string;
  summary: string;
  dateRange: {
    preset: string;
    start: string;
    end: string;
    startKey: string;
    endInclusiveKey: string;
    timezone: string;
  };
  metrics: AnalystMetric[];
  charts: AnalystChartSpec[];
  recommendations: AnalystRecommendation[];
  evidence: AnalystEvidence[];
  limitations: string[];
  fallbackUsed: boolean;
  modelSelected: string | null;
  generatedAt: string;
}

export function useAnalystCapabilities() {
  const accountKey = getAdminAccountKey();
  return useQuery({
    queryKey: ["admin", "analyst", accountKey, "capabilities"],
    queryFn: () =>
      adminFetch<{
        agent: string;
        readOnly: boolean;
        tools: Array<{ name: string; description: string; readOnly: boolean }>;
      }>("/api/admin/analyst/capabilities"),
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
}

export function useAnalystChatMutation() {
  return useMutation({
    mutationFn: async ({
      message,
      preset,
      history,
      signal,
    }: {
      message: string;
      preset: AnalystDatePreset;
      history: Array<{ role: "user" | "assistant"; content: string }>;
      signal?: AbortSignal;
    }) => {
      return adminFetch<AnalystChatResponse>("/api/admin/analyst/chat", {
        method: "POST",
        signal,
        body: JSON.stringify({
          message,
          dateRange: { preset },
          timezone: "Asia/Kolkata",
          history: history.slice(-6),
        }),
      });
    },
  });
}

export async function downloadAnalyticsCsv({
  reportType,
  preset,
}: {
  reportType: string;
  preset: AnalystDatePreset;
}) {
  const token = localStorage.getItem("token");
  const qs = new URLSearchParams({ reportType, preset, timezone: "Asia/Kolkata" }).toString();
  const res = await fetch(`${API_BASE_URL}/api/admin/analytics/export?${qs}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new Error("Failed to export CSV report.");
  }
  const csvText = await res.text();
  const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `sip-soothe-${reportType}-${preset}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
