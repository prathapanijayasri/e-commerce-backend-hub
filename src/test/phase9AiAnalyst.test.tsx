import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AiAnalyst from "@/pages/admin/AiAnalyst";
import AnalystChart from "@/components/admin/AnalystChart";

function renderWithClient(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/admin/ai-analyst"]}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Phase 9 — AI Business Analyst Frontend", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.setItem("token", "admin-test-jwt");
    localStorage.setItem("sip_and_soothe_user_id", "admin-1");
  });

  it("renders analyst UI, submits a question, and displays evidence, metrics, and fallback badge", async () => {
    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes("/api/admin/dashboard")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            metrics: {
              totalOrders: 12,
              demoOrders: 10,
              demoOrderValue: 2500,
              lowStockProducts: 2,
            },
          }),
        };
      }
      if (url.includes("/api/admin/analyst/chat")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            answer: "There were 12 total orders. Demo order value is ₹2500 (NOT revenue).",
            summary: "12 total orders; ₹2500 demo value.",
            dateRange: {
              preset: "last_30d",
              start: "",
              end: "",
              startKey: "2026-11-23",
              endInclusiveKey: "2026-12-22",
              timezone: "Asia/Kolkata",
            },
            metrics: [
              { id: "total_orders", label: "Total Orders", value: 12, unit: "orders", evidenceId: "E1" },
            ],
            charts: [],
            recommendations: [
              {
                title: "Review demo stock replenishment",
                observation: "2 low-stock items detected.",
                evidenceId: "E1",
                priority: "medium",
                limitation: "Advisory only.",
              },
            ],
            evidence: [
              {
                id: "E1",
                tool: "getBusinessOverview",
                dateRange: "2026-11-23 to 2026-12-22 (Asia/Kolkata)",
                generatedAt: new Date().toISOString(),
                durationMs: 12,
              },
            ],
            limitations: ["Demo order value is not real revenue."],
            fallbackUsed: true,
            modelSelected: null,
            generatedAt: new Date().toISOString(),
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    }) as unknown as typeof fetch;

    renderWithClient(<AiAnalyst />);

    expect(await screen.findByText(/AI Business Analyst/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Export CSV/i })).toBeInTheDocument();

    const suggestion = screen.getByRole("button", { name: /How is my coffee shop performing\?/i });
    fireEvent.click(suggestion);
    fireEvent.click(screen.getByRole("button", { name: /ask/i }));

    await waitFor(() => {
      expect(screen.getByText(/Deterministic Fallback Summary/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/E1: getBusinessOverview/i)).toBeInTheDocument();
    expect(screen.getByText(/Review demo stock replenishment/i)).toBeInTheDocument();
    expect(screen.getByText(/Demo order value is not real revenue/i)).toBeInTheDocument();
  });

  it("rejects invalid/NaN chart specs safely", () => {
    render(
      <AnalystChart
        spec={{
          id: "bad-1",
          type: "bar",
          title: "Broken Chart",
          xKey: "label",
          series: [{ key: "val", label: "Val" }],
          data: [{ label: "A", val: Number.NaN }],
          evidenceId: "E9",
        }}
      />
    );
    expect(screen.getByText(/Chart unavailable or unsupported/i)).toBeInTheDocument();
  });

  it("clears analyst conversation state when switching admin accounts", async () => {
    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes("/api/admin/dashboard")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ metrics: { totalOrders: 1, demoOrders: 1, demoOrderValue: 250, lowStockProducts: 0 } }),
        };
      }
      if (url.includes("/api/admin/analyst/chat")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            answer: "Secret admin-1 report",
            summary: "Secret admin-1 summary",
            dateRange: { preset: "last_30d", start: "", end: "", startKey: "2026-11-23", endInclusiveKey: "2026-12-22", timezone: "Asia/Kolkata" },
            metrics: [],
            charts: [],
            recommendations: [],
            evidence: [],
            limitations: [],
            fallbackUsed: false,
            modelSelected: "gemini-3.5-flash-lite",
            generatedAt: new Date().toISOString(),
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    }) as unknown as typeof fetch;

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { rerender } = render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/admin/ai-analyst"]}>
          <AiAnalyst />
        </MemoryRouter>
      </QueryClientProvider>
    );

    fireEvent.click(await screen.findByRole("button", { name: /How is my coffee shop performing\?/i }));
    fireEvent.click(screen.getByRole("button", { name: /ask/i }));
    expect(await screen.findByText(/Secret admin-1 report/i)).toBeInTheDocument();

    localStorage.setItem("sip_and_soothe_user_id", "admin-2");
    rerender(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/admin/ai-analyst"]}>
          <AiAnalyst />
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.queryByText(/Secret admin-1 report/i)).not.toBeInTheDocument();
    });
  });
});
