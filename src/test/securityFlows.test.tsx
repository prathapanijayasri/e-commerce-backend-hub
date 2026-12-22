import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";
import { CartProvider, useCart } from "@/context/CartContext";
import { menuItems } from "@/data/menuItems";
import Checkout from "@/pages/Checkout";
import MyOrders from "@/pages/MyOrders";
import ChatBot from "@/components/ChatBot";

const espresso = menuItems.find((i) => i.id === "espresso")!;

function SeedCart({ children }: { children: React.ReactNode }) {
  const { addItem } = useCart();
  useEffect(() => {
    addItem(espresso, 2);
  }, [addItem]);
  return <>{children}</>;
}

describe("Checkout, Auth Expiry, and AI Chat Security Flows", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    // jsdom does not implement scrollIntoView
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("displays demo mode messaging and sends only { id, quantity } in checkout payload", async () => {
    localStorage.setItem("token", "valid-test-token");
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/api/orders") && init?.method === "POST") {
        return {
          ok: true,
          status: 201,
          json: async () => ({
            message: "Demo order placed",
            order: { _id: "order-1", total: 500, paymentStatus: "demo_unpaid" },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          items: [
            {
              id: "espresso",
              name: "Espresso",
              description: "Bold shot",
              image: "/images/espresso.jpg",
              price: 250,
              priceInMinorUnits: 25000,
              quantity: 2,
            },
          ],
          total: 500,
          totalInMinorUnits: 50000,
          itemCount: 2,
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/checkout"]}>
          <CartProvider>
            <SeedCart>
              <Routes>
                <Route path="/checkout" element={<Checkout />} />
                <Route path="/auth" element={<div>Auth Page</div>} />
              </Routes>
            </SeedCart>
          </CartProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText(/Demo Mode · No Real Payment/i)).toBeInTheDocument();
    expect(screen.getAllByText(/demo_unpaid/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByAltText(/UPI QR Code/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Place Demo Order/i }));

    await waitFor(() => {
      const orderCalls = fetchMock.mock.calls.filter(
        ([u, i]) => String(u).endsWith("/api/orders") && i?.method === "POST"
      );
      expect(orderCalls).toHaveLength(1);
    });

    const [, init] = fetchMock.mock.calls.find(
      ([u, i]) => String(u).endsWith("/api/orders") && i?.method === "POST"
    )!;
    const parsedBody = JSON.parse(init.body as string);
    expect(parsedBody).toEqual({
      items: [{ id: "espresso", quantity: 2 }],
      expectedTotalInMinorUnits: 50000,
    });
    expect(parsedBody.total).toBeUndefined();
    expect(parsedBody.items[0].price).toBeUndefined();
    expect(parsedBody.items[0].name).toBeUndefined();
  });

  it("clears expired JWT and redirects to /auth on 401 in MyOrders", async () => {
    localStorage.setItem("token", "expired-test-token");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ message: "Session expired" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <MemoryRouter initialEntries={["/my-orders"]}>
        <Routes>
          <Route path="/my-orders" element={<MyOrders />} />
          <Route path="/auth" element={<div>Auth Page</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText("Auth Page")).toBeInTheDocument();
    expect(localStorage.getItem("token")).toBeNull();
  });

  it("caps outgoing AI chat conversation history to 12 messages", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ reply: "Try a Cold Brew!" }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <CartProvider>
            <ChatBot />
          </CartProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );
    fireEvent.click(screen.getByRole("button", { name: /Open coffee assistant/i }));

    const input = screen.getByPlaceholderText(/Ask for a drink or manage your cart/i);

    for (let i = 1; i <= 8; i++) {
      fireEvent.change(input, { target: { value: `mood ${i}` } });
      fireEvent.keyDown(input, { key: "Enter" });
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(i));
    }

    const lastCallInit = fetchMock.mock.calls[fetchMock.mock.calls.length - 1][1];
    const lastPayload = JSON.parse(lastCallInit.body as string);
    expect(lastPayload.messages.length).toBeLessThanOrEqual(12);
  });
});
