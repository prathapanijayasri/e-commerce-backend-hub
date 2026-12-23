import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminLayout from "@/layouts/AdminLayout";
import AiAnalyst from "@/pages/admin/AiAnalyst";
import Settings from "@/pages/admin/Settings";
import Payments from "@/pages/admin/Payments";
import AnalystChart from "@/components/admin/AnalystChart";

const mockChatMutateAsync = vi.fn();

vi.mock("@/hooks/useAdmin", () => ({
  useAdminMe: () => ({
    data: {
      administrator: { id: "admin-1", name: "Test Admin", email: "admin@local.test", role: "admin" },
      businessTimezone: "Asia/Kolkata",
      version: "1.0.0",
    },
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
  useAdminDashboard: () => ({
    data: {
      metrics: {
        totalOrders: 3,
        demoOrders: 1,
        demoOrderValue: 200,
        verifiedRevenue: 0,
        verifiedPaidOrders: 0,
        totalCustomers: 1,
        activeCanonicalProducts: 12,
        archivedProducts: 0,
        lowStockProducts: 0,
        outOfStockProducts: 0,
      },
      recentOrders: [],
      mostOrderedProducts: [],
      ordersByStatus: [],
      dateRange: { timezone: "Asia/Kolkata" },
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

vi.mock("@/hooks/useBusinessAnalyst", () => ({
  useAnalystChatMutation: () => ({
    mutateAsync: mockChatMutateAsync,
    isPending: false,
  }),
  downloadAnalyticsCsv: vi.fn(),
}));

vi.mock("@/hooks/usePayments", () => ({
  useAdminPayments: () => ({
    data: {
      summary: {
        attempts: 1,
        capturedCount: 1,
        simulatedCapturedValue: 500,
        simulatedRefundedValue: 200,
        netSimulatedValue: 300,
        verifiedRealPaidRevenue: 0,
      },
      items: [
        {
          paymentId: "pay-1",
          orderNumber: "SS-ISO-TEST-001",
          amount: 500,
          currency: "INR",
          mode: "test",
          status: "partially_refunded",
          reservationStatus: "consumed",
          refundStatus: "partially_refunded",
        },
      ],
    },
    isLoading: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  }),
  paymentApiFetch: vi.fn().mockResolvedValue({}),
}));

function wrap(ui: React.ReactElement, initialEntry = "/admin") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialEntry]}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Phase 10.5 — Admin Dashboard Transformation", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("token", "test-admin-token-synthetic");
    mockChatMutateAsync.mockReset();
  });

  it("supports accessible mobile navigation drawer open, Escape dismissal, and focus restoration", () => {
    wrap(
      <Routes>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<div>Overview Content</div>} />
        </Route>
      </Routes>
    );

    const openBtn = screen.getByRole("button", { name: /open navigation/i });
    expect(openBtn).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(openBtn);
    expect(openBtn).toHaveAttribute("aria-expanded", "true");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(openBtn).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(openBtn);
  });

  it("populates AiAnalyst prompt on suggested question click without auto-invoking the API", () => {
    wrap(<AiAnalyst />, "/admin/ai-analyst");

    expect(mockChatMutateAsync).not.toHaveBeenCalled();
    expect(screen.getByText(/read-only analytics/i)).toBeInTheDocument();

    const suggestion = screen.getByRole("button", { name: "What are my top five products?" });
    fireEvent.click(suggestion);

    const input = screen.getByLabelText("Ask AI Business Analyst") as HTMLInputElement;
    expect(input.value).toBe("What are my top five products?");
    expect(mockChatMutateAsync).not.toHaveBeenCalled();
  });

  it("renders static deployment policy showing Razorpay disabled in Settings", () => {
    wrap(<Settings />, "/admin/settings");
    expect(screen.getByText(/Approved Deployment Scope \(Static Policy\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Current approved deployment scope: Razorpay disabled/i)).toBeInTheDocument();
    expect(screen.getByText(/Strictly Read-Only \(12 Tools\)/i)).toBeInTheDocument();
  });

  it("separates simulated payments from verified real revenue in Payments page", () => {
    wrap(<Payments />, "/admin/payments");
    expect(screen.getByText("₹500")).toBeInTheDocument();
    expect(screen.getByText("₹300")).toBeInTheDocument();
    expect(screen.getByText("₹0")).toBeInTheDocument();
    expect(screen.getByText(/Simulated refunded: ₹200/i)).toBeInTheDocument();
    expect(screen.getByText(/test \(sim\)/i)).toBeInTheDocument();
  });

  it("shows honest unavailable state instead of converting null suppressed values to zero in AnalystChart", () => {
    render(
      <AnalystChart
        spec={{
          id: "c1",
          type: "bar",
          title: "Customer Segments",
          xKey: "segment",
          series: [{ key: "count", label: "Customers" }],
          data: [{ segment: "Returning", count: null as unknown as number }],
          evidenceId: "E1",
        }}
      />
    );
    expect(screen.getByText(/chart unavailable or unsupported/i)).toBeInTheDocument();
  });
});
