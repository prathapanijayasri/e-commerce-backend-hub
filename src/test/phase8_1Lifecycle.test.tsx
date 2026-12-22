import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PaymentStatus from "@/pages/PaymentStatus";

function makeClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

describe("Phase 8.1 — Payment Lifecycle & Session Isolation", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("clears token and redirects to /auth when PaymentStatus receives 401", async () => {
    localStorage.setItem("token", "expired-jwt");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ message: "Session expired" }),
      })
    );

    render(
      <QueryClientProvider client={makeClient()}>
        <MemoryRouter initialEntries={["/payment/status/pay-401"]}>
          <Routes>
            <Route path="/payment/status/:paymentId" element={<PaymentStatus />} />
            <Route path="/auth" element={<div>Login Required Page</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText("Login Required Page")).toBeInTheDocument();
    expect(localStorage.getItem("token")).toBeNull();
  });

  it("renders Reconciliation Required state and warns customer not to pay again", async () => {
    localStorage.setItem("token", "valid-jwt");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          payment: {
            paymentId: "pay-recon-1",
            orderId: null,
            orderNumber: null,
            provider: "razorpay",
            mode: "test",
            currency: "INR",
            amountInMinorUnits: 50000,
            amount: 500,
            refundedAmount: 0,
            providerOrderId: "order_test_1",
            providerPaymentId: "pay_test_1",
            status: "reconciliation_required",
            refundStatus: "none",
            safeFailureReason: null,
            reconciliationReason: "Late capture after reservation expiry.",
          },
        }),
      })
    );

    render(
      <QueryClientProvider client={makeClient()}>
        <MemoryRouter initialEntries={["/payment/status/pay-recon-1"]}>
          <Routes>
            <Route path="/payment/status/:paymentId" element={<PaymentStatus />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText("Reconciliation Required")).toBeInTheDocument();
    expect(screen.getByText(/Please do not pay again/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Check Status/i })).toBeInTheDocument();
  });

  it("shows unavailable error state with Retry and My Orders links on server failure", async () => {
    localStorage.setItem("token", "valid-jwt");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => ({ message: "Internal error" }),
      })
    );

    render(
      <QueryClientProvider client={makeClient()}>
        <MemoryRouter initialEntries={["/payment/status/pay-err-1"]}>
          <Routes>
            <Route path="/payment/status/:paymentId" element={<PaymentStatus />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText("Payment Status Unavailable")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /My Orders/i })).toHaveAttribute("href", "/my-orders");
  });
});
