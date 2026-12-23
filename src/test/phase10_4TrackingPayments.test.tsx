import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PaymentStatus from "@/pages/PaymentStatus";
import OrderTrackingTimeline from "@/components/orders/OrderTrackingTimeline";

function makeClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

describe("Phase 10.4 — Payment Status Refund & Pending Presentation", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("displays simulated refunded and remaining amounts accurately for partial refunds", async () => {
    localStorage.setItem("token", "valid-jwt");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          payment: {
            paymentId: "pay-partial-1",
            orderId: "ord-1",
            orderNumber: "SS-TEST-PARTIAL",
            provider: "razorpay",
            mode: "test",
            currency: "INR",
            amountInMinorUnits: 50000,
            amount: 500,
            refundedAmount: 200,
            providerOrderId: "order_test_1",
            providerPaymentId: "pay_test_1",
            status: "partially_refunded",
            refundStatus: "partially_refunded",
            safeFailureReason: null,
            reconciliationReason: null,
          },
        }),
      })
    );

    render(
      <QueryClientProvider client={makeClient()}>
        <MemoryRouter initialEntries={["/payment/status/pay-partial-1"]}>
          <Routes>
            <Route path="/payment/status/:paymentId" element={<PaymentStatus />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText("SS-TEST-PARTIAL")).toBeInTheDocument();
    expect(screen.getByText("Simulated Refunded")).toBeInTheDocument();
    expect(screen.getByText("₹200")).toBeInTheDocument();
    expect(screen.getByText("Remaining Simulated")).toBeInTheDocument();
    expect(screen.getByText("₹300")).toBeInTheDocument();
    expect(screen.getByText("Partially refunded")).toBeInTheDocument();
  });

  it("shows Payment Verification Pending and Check Status without claiming success", async () => {
    localStorage.setItem("token", "valid-jwt");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          payment: {
            paymentId: "pay-pend-1",
            orderId: null,
            orderNumber: null,
            provider: "razorpay",
            mode: "test",
            currency: "INR",
            amountInMinorUnits: 35000,
            amount: 350,
            refundedAmount: 0,
            providerOrderId: "order_test_2",
            providerPaymentId: "pay_test_2",
            status: "authorized",
            refundStatus: "none",
            safeFailureReason: null,
            reconciliationReason: null,
          },
        }),
      })
    );

    render(
      <QueryClientProvider client={makeClient()}>
        <MemoryRouter initialEntries={["/payment/status/pay-pend-1"]}>
          <Routes>
            <Route path="/payment/status/:paymentId" element={<PaymentStatus />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText("Payment Verification Pending")).toBeInTheDocument();
    expect(screen.queryByText("Simulated Payment Verified")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Check Status/i })).toBeInTheDocument();
  });

  it("displays full simulated refund with zero remaining simulated value", async () => {
    localStorage.setItem("token", "valid-jwt");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          payment: {
            paymentId: "pay-full-1",
            orderId: "ord-2",
            orderNumber: "SS-TEST-FULL",
            provider: "razorpay",
            mode: "test",
            currency: "INR",
            amountInMinorUnits: 50000,
            amount: 500,
            refundedAmount: 500,
            providerOrderId: "order_test_3",
            providerPaymentId: "pay_test_3",
            status: "refunded",
            refundStatus: "refunded",
            safeFailureReason: null,
            reconciliationReason: null,
          },
        }),
      })
    );

    render(
      <QueryClientProvider client={makeClient()}>
        <MemoryRouter initialEntries={["/payment/status/pay-full-1"]}>
          <Routes>
            <Route path="/payment/status/:paymentId" element={<PaymentStatus />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText("SS-TEST-FULL")).toBeInTheDocument();
    expect(screen.getByText("Simulated Refunded")).toBeInTheDocument();
    expect(screen.getByText("₹500")).toBeInTheDocument();
    expect(screen.getByText("Remaining Simulated")).toBeInTheDocument();
    expect(screen.getByText("₹0")).toBeInTheDocument();
    expect(screen.getByText("refunded")).toBeInTheDocument();
  });

  it("renders 'Completed — time unavailable' instead of 'Pending' for completed stages missing timestamps", () => {
    render(
      <OrderTrackingTimeline
        status="preparing"
        history={[
          { status: "placed", timestamp: "2026-12-23T10:00:00.000Z" },
          { status: "preparing", timestamp: "2026-12-23T10:10:00.000Z" },
        ]}
      />
    );
    expect(screen.getByText("Completed — time unavailable")).toBeInTheDocument();
    expect(screen.getAllByText("Pending")).toHaveLength(2);
  });

  it("renders cancelled timeline without misleading future pending stages", () => {
    render(
      <OrderTrackingTimeline
        status="cancelled"
        history={[
          { status: "placed", timestamp: "2026-12-23T10:00:00.000Z" },
          { status: "cancelled", timestamp: "2026-12-23T10:05:00.000Z" },
        ]}
      />
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/Order Cancelled/i);
    expect(screen.getAllByText("Not reached").length).toBeGreaterThanOrEqual(4);
  });
});
