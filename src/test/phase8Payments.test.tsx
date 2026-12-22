import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";
import { CartProvider, useCart } from "@/context/CartContext";
import { menuItems } from "@/data/menuItems";
import Checkout from "@/pages/Checkout";
import PaymentStatus from "@/pages/PaymentStatus";
import AdminPayments from "@/pages/admin/Payments";

const espresso = menuItems.find((i) => i.id === "espresso")!;

function SeedCart({ children }: { children: React.ReactNode }) {
  const { addItem } = useCart();
  useEffect(() => {
    addItem(espresso, 1);
  }, [addItem]);
  return <>{children}</>;
}

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

describe("Phase 8 — Razorpay Test Mode UI", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps Razorpay Test Payment disabled by default and preserves Demo Checkout", async () => {
    localStorage.setItem("token", "valid-token");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        if (url.includes("/api/payments/config")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              enabled: false,
              mode: "disabled",
              provider: "razorpay",
              currency: "INR",
              reservationTtlMinutes: 15,
              webhookConfigured: false,
              notice: "Test Mode — simulated payment only. No real money will be charged.",
              disabledReason: "Razorpay Test Mode is disabled by server configuration.",
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            items: [{ ...espresso, priceInMinorUnits: 25000, quantity: 1 }],
            total: 250,
            totalInMinorUnits: 25000,
            itemCount: 1,
          }),
        };
      })
    );

    render(
      <QueryClientProvider client={makeQueryClient()}>
        <MemoryRouter initialEntries={["/checkout"]}>
          <CartProvider>
            <SeedCart>
              <Routes>
                <Route path="/checkout" element={<Checkout />} />
              </Routes>
            </SeedCart>
          </CartProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    const testRadio = await screen.findByRole("radio", { name: /Razorpay Test Payment/i });
    expect(testRadio).toBeDisabled();
    expect(screen.getByRole("radio", { name: /Demo Checkout/i })).toBeChecked();
    expect(screen.getByRole("button", { name: /Place Demo Order/i })).toBeEnabled();
    expect(screen.queryByLabelText(/CVV/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Card Number/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/UPI PIN/i)).not.toBeInTheDocument();
  });

  it("shows prominent Test Mode notice when Razorpay Test Mode is enabled", async () => {
    localStorage.setItem("token", "valid-token");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        if (url.includes("/api/payments/config")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              enabled: true,
              mode: "test",
              provider: "razorpay",
              currency: "INR",
              reservationTtlMinutes: 15,
              webhookConfigured: true,
              notice: "Test Mode — simulated payment only. No real money will be charged.",
              disabledReason: null,
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            items: [{ ...espresso, priceInMinorUnits: 25000, quantity: 1 }],
            total: 250,
            totalInMinorUnits: 25000,
            itemCount: 1,
          }),
        };
      })
    );

    render(
      <QueryClientProvider client={makeQueryClient()}>
        <MemoryRouter initialEntries={["/checkout"]}>
          <CartProvider>
            <SeedCart>
              <Routes>
                <Route path="/checkout" element={<Checkout />} />
              </Routes>
            </SeedCart>
          </CartProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    const testRadio = await screen.findByRole("radio", { name: /Razorpay Test Payment/i });
    expect(testRadio).not.toBeDisabled();
    fireEvent.click(testRadio);
    expect(
      await screen.findByText(/Test Mode — simulated payment only\. No real money will be charged\./i)
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Pay ₹250 \(Test Mode\)/i })).toBeEnabled();
  });

  it("renders authoritative verified status on PaymentStatus page", async () => {
    localStorage.setItem("token", "valid-token");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          payment: {
            paymentId: "pay-local-1",
            orderId: "ord-1",
            orderNumber: "ORD-TEST-001",
            provider: "razorpay",
            mode: "test",
            currency: "INR",
            amountInMinorUnits: 25000,
            amount: 250,
            refundedAmountInMinorUnits: 0,
            refundedAmount: 0,
            status: "captured",
            refundStatus: "none",
          },
        }),
      })
    );

    render(
      <QueryClientProvider client={makeQueryClient()}>
        <MemoryRouter initialEntries={["/payment/status/pay-local-1"]}>
          <Routes>
            <Route path="/payment/status/:paymentId" element={<PaymentStatus />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText(/Simulated Payment Verified/i)).toBeInTheDocument();
    expect(screen.getByText("ORD-TEST-001")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Track Order/i })).toHaveAttribute("href", "/orders/ord-1/track");
  });

  it("renders Admin Test Mode Payments dashboard with real revenue separated at ₹0", async () => {
    localStorage.setItem("token", "admin-token");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          summary: {
            attempts: 2,
            capturedCount: 1,
            simulatedCapturedValue: 500,
            simulatedRefundedValue: 0,
            netSimulatedValue: 500,
            verifiedRealPaidRevenue: 0,
          },
          items: [
            {
              paymentId: "pay-local-2",
              orderNumber: "ORD-TEST-002",
              amount: 500,
              currency: "INR",
              mode: "test",
              status: "captured",
              reservationStatus: "consumed",
              refundStatus: "none",
            },
          ],
        }),
      })
    );

    render(
      <QueryClientProvider client={makeQueryClient()}>
        <MemoryRouter initialEntries={["/admin/payments"]}>
          <Routes>
            <Route path="/admin/payments" element={<AdminPayments />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText("ORD-TEST-002")).toBeInTheDocument();
    expect(screen.getByText(/Verified Real Revenue/i)).toBeInTheDocument();
    expect(screen.getByText("₹0")).toBeInTheDocument();
    expect(screen.getByText(/Test Mode only — Live disabled/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Reconcile/i })).toBeInTheDocument();
  });
});
