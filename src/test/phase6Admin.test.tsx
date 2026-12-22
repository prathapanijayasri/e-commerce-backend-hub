import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import AdminRouteGuard from "@/components/admin/AdminRouteGuard";
import AdminErrorBoundary from "@/components/admin/AdminErrorBoundary";
import AdminDashboard from "@/pages/admin/Dashboard";
import StatusBadge from "@/components/admin/StatusBadge";

function renderWithQuery(ui: React.ReactElement, initialEntries = ["/admin"]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Phase 6 Frontend: Admin Portal Security & Rendering", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("redirects unauthenticated visitors from /admin to /auth", () => {
    renderWithQuery(
      <Routes>
        <Route path="/auth" element={<div>Login Page</div>} />
        <Route
          path="/admin"
          element={
            <AdminRouteGuard>
              <div>Admin Secret</div>
            </AdminRouteGuard>
          }
        />
      </Routes>
    );
    expect(screen.getByText("Login Page")).toBeInTheDocument();
  });

  it("displays Access Denied when a non-admin receives 403", async () => {
    localStorage.setItem("token", "customer-jwt");
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ message: "Forbidden. Admin privileges required." }),
    }) as unknown as typeof fetch;

    renderWithQuery(
      <AdminRouteGuard>
        <div>Admin Secret</div>
      </AdminRouteGuard>
    );

    await waitFor(() => {
      expect(screen.getByText("Access Denied")).toBeInTheDocument();
    });
    expect(screen.queryByText("Admin Secret")).not.toBeInTheDocument();
  });

  it("renders dashboard with strict demo vs verified revenue separation", async () => {
    localStorage.setItem("token", "admin-jwt");
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        dateRange: { range: "30d", start: "2026-11-22", end: "2026-12-22", timezone: "Asia/Kolkata" },
        metrics: {
          totalOrders: 5,
          demoOrders: 5,
          verifiedPaidOrders: 0,
          verifiedRevenue: 0,
          demoOrderValue: 1750,
          totalCustomers: 3,
          activeCanonicalProducts: 12,
          archivedProducts: 0,
          lowStockProducts: 1,
          outOfStockProducts: 0,
        },
        ordersByStatus: [{ status: "placed", count: 5 }],
        recentOrders: [],
        mostOrderedProducts: [{ productCode: "espresso", name: "Espresso", quantity: 4, verifiedRevenue: 0, demoOrderValue: 1000 }],
      }),
    }) as unknown as typeof fetch;

    renderWithQuery(<AdminDashboard />);

    await waitFor(() => {
      expect(screen.getByText("Business Overview")).toBeInTheDocument();
    });
    expect(screen.getByText("₹0")).toBeInTheDocument();
    expect(screen.getByText("₹1750")).toBeInTheDocument();
    expect(screen.getByText(/NOT real revenue/i)).toBeInTheDocument();
    expect(screen.getByText("Espresso")).toBeInTheDocument();
  });

  it("shows Connection Issue with Retry on temporary 5xx error instead of Access Denied", async () => {
    localStorage.setItem("token", "admin-jwt");
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ message: "Service temporarily unavailable." }),
    }) as unknown as typeof fetch;

    renderWithQuery(
      <AdminRouteGuard>
        <div>Admin Secret</div>
      </AdminRouteGuard>
    );

    await waitFor(() => {
      expect(screen.getByText("Connection Issue")).toBeInTheDocument();
    });
    expect(screen.queryByText("Access Denied")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
  });

  it("catches render errors in AdminErrorBoundary instead of blank screen", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const Bomb = () => {
      throw new Error("Simulated chart crash");
    };

    renderWithQuery(
      <AdminErrorBoundary title="Dashboard View Error">
        <Bomb />
      </AdminErrorBoundary>
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("Dashboard View Error")).toBeInTheDocument();
    expect(screen.getByText("Simulated chart crash")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
    spy.mockRestore();
  });

  it("renders StatusBadge safely for null/undefined and legacy order statuses", () => {
    const { rerender } = render(<StatusBadge status={undefined} />);
    expect(screen.getByText("Legacy")).toBeInTheDocument();
    rerender(<StatusBadge status="legacy_unverified" />);
    expect(screen.getByText("Legacy (unverified)")).toBeInTheDocument();
    rerender(<StatusBadge status="demo_unpaid" />);
    expect(screen.getByText("Demo (unpaid)")).toBeInTheDocument();
  });
});
