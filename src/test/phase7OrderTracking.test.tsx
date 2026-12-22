import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import OrderTracking from "@/pages/OrderTracking";
import OrderTrackingTimeline from "@/components/orders/OrderTrackingTimeline";
import TrackingConnectionStatus from "@/components/orders/TrackingConnectionStatus";

function renderTracking(orderId = "507f1f77bcf86cd799439011") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[`/orders/${orderId}/track`]}>
        <Routes>
          <Route path="/orders/:orderId/track" element={<OrderTracking />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Phase 7 Frontend: Real-Time Order Tracking", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("token", "test-customer-jwt");
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("renders order tracking snapshot with demo label and progress timeline", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        orderId: "507f1f77bcf86cd799439011",
        orderNumber: "SS-20261222-ABC123",
        status: "preparing",
        statusVersion: 3,
        paymentStatus: "demo_unpaid",
        trackingAvailable: true,
        isLegacyOrder: false,
        items: [{ id: "espresso", name: "Espresso", quantity: 2, price: 250 }],
        total: 500,
        currency: "INR",
        statusHistory: [
          { status: "placed", timestamp: "2026-12-22T06:00:00.000Z" },
          { status: "confirmed", timestamp: "2026-12-22T06:02:00.000Z" },
          { status: "preparing", timestamp: "2026-12-22T06:04:00.000Z" },
        ],
        createdAt: "2026-12-22T06:00:00.000Z",
        updatedAt: "2026-12-22T06:04:00.000Z",
      }),
    }) as unknown as typeof fetch;

    renderTracking();

    await waitFor(() => {
      expect(screen.getByText("SS-20261222-ABC123")).toBeInTheDocument();
    });
    expect(screen.getByText("Preparing Your Coffee")).toBeInTheDocument();
    expect(screen.getByText("Current")).toBeInTheDocument();
    expect(screen.getByText("Demo (unpaid)")).toBeInTheDocument();
    expect(screen.getByText(/2× Espresso/i)).toBeInTheDocument();
  });

  it("displays honest message for historical legacy orders", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        orderId: "507f1f77bcf86cd799439012",
        orderNumber: "LEGACY-99439012",
        status: "legacy_unknown",
        statusVersion: 0,
        paymentStatus: "legacy_unverified",
        trackingAvailable: false,
        isLegacyOrder: true,
        message: "Live tracking is unavailable for this historical order.",
        items: [{ id: "drip", name: "Drip Coffee", quantity: 1, price: 200 }],
        total: 200,
        currency: "INR",
        statusHistory: [],
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }),
    }) as unknown as typeof fetch;

    renderTracking("507f1f77bcf86cd799439012");

    await waitFor(() => {
      expect(
        screen.getByText("Live tracking is unavailable for this historical order.")
      ).toBeInTheDocument();
    });
    expect(screen.getByText("LEGACY-99439012")).toBeInTheDocument();
  });

  it("renders cancelled state clearly without marking future stages active", () => {
    render(
      <OrderTrackingTimeline
        status="cancelled"
        history={[
          { status: "placed", timestamp: "2026-12-22T06:00:00.000Z" },
          { status: "cancelled", timestamp: "2026-12-22T06:03:00.000Z" },
        ]}
      />
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Order Cancelled");
    expect(screen.queryByText("Current")).not.toBeInTheDocument();
  });

  it("renders accurate labels for connection states", () => {
    const { rerender } = render(
      <TrackingConnectionStatus state="connected" lastSyncedAt={null} />
    );
    expect(screen.getByText("Live updates connected")).toBeInTheDocument();
    rerender(<TrackingConnectionStatus state="reconnecting" lastSyncedAt={null} />);
    expect(screen.getByText("Reconnecting…")).toBeInTheDocument();
    rerender(<TrackingConnectionStatus state="polling" lastSyncedAt={null} />);
    expect(screen.getByText("Checking for updates")).toBeInTheDocument();
  });

  it("shows Loading order tracking... while pending and Retry on network error", async () => {
    let rejectFetch!: (err: Error) => void;
    global.fetch = vi.fn().mockReturnValue(
      new Promise((_, reject) => {
        rejectFetch = reject;
      })
    ) as unknown as typeof fetch;

    renderTracking();
    expect(screen.getByText("Loading order tracking...")).toBeInTheDocument();
    expect(screen.queryByText("Order Unavailable")).not.toBeInTheDocument();

    rejectFetch(new Error("Failed to fetch"));
    await waitFor(
      () => {
        expect(screen.getByText("Unable to connect. Please try again.")).toBeInTheDocument();
      },
      { timeout: 3000 }
    );
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
  });

  it("shows safe unavailable message on 404 and session expired message on 401", async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 404,
      json: async () => ({ message: "Order not found." }),
    }) as unknown as typeof fetch;

    const { unmount } = renderTracking();
    await waitFor(() => {
      expect(screen.getByText("This order is unavailable.")).toBeInTheDocument();
    });
    unmount();

    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ message: "Token expired." }),
    }) as unknown as typeof fetch;

    renderTracking();
    await waitFor(() => {
      expect(screen.getByText("Your session has expired. Please log in again.")).toBeInTheDocument();
    });
  });
});
