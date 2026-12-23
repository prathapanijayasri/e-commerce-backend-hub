import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";
import { CartProvider, useCart } from "@/context/CartContext";
import { menuItems } from "@/data/menuItems";
import Auth from "@/pages/Auth";
import CartSection from "@/components/CartSection";
import MyOrders from "@/pages/MyOrders";

const espresso = menuItems.find((i) => i.id === "espresso")!;

function SeedCart({ children }: { children: React.ReactNode }) {
  const { addItem } = useCart();
  useEffect(() => {
    addItem(espresso, 2);
  }, [addItem]);
  return <>{children}</>;
}

function wrap(ui: React.ReactElement, initialEntries = ["/"]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={initialEntries}>
        <CartProvider>{ui}</CartProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Phase 10.2 — Customer Commerce Experience", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders Auth with accessible labels, password toggle, and inline error message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ message: "Invalid email or password." }),
      })
    );

    render(wrap(<Auth />, ["/auth"]));
    const pw = screen.getByLabelText("Password");
    expect(pw).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: /Show password/i }));
    expect(pw).toHaveAttribute("type", "text");

    fireEvent.change(screen.getByLabelText(/Email address/i), { target: { value: "bad@test.local" } });
    fireEvent.change(pw, { target: { value: "secret123" } });
    fireEvent.click(screen.getByRole("button", { name: /^Sign In$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password.");
  });

  it("renders CartSection empty state and populated quantity/remove controls", () => {
    const { unmount } = render(wrap(<CartSection />));
    expect(screen.getByText(/Your cart is empty/i)).toBeInTheDocument();
    unmount();

    render(
      wrap(
        <SeedCart>
          <CartSection />
        </SeedCart>
      )
    );
    expect(screen.getByText("Espresso")).toBeInTheDocument();
    expect(screen.getAllByText("₹500").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("button", { name: /Increase quantity of Espresso/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Decrease quantity of Espresso/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Remove Espresso from cart/i })).toBeInTheDocument();
  });

  it("renders MyOrders with demo, simulated Test Mode, legacy badges, and Track Order link", async () => {
    localStorage.setItem("token", "valid-jwt");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => [
          {
            _id: "ord-demo",
            orderNumber: "SS-DEMO-1",
            status: "placed",
            paymentStatus: "demo_unpaid",
            total: 250,
            items: [{ id: "espresso", name: "Espresso", quantity: 1, price: 250 }],
            createdAt: new Date().toISOString(),
          },
          {
            _id: "ord-test",
            orderNumber: "SS-TEST-1",
            status: "preparing",
            paymentStatus: "test_paid",
            paymentId: "pay-1",
            total: 350,
            items: [{ id: "cappuccino", name: "Cappuccino", quantity: 1, price: 350 }],
            createdAt: new Date().toISOString(),
          },
          {
            _id: "ord-legacy",
            total: 100,
            items: [{ name: "Legacy Drink", quantity: 1, price: 100 }],
            createdAt: new Date().toISOString(),
          },
        ],
      })
    );

    render(
      wrap(
        <Routes>
          <Route path="/my-orders" element={<MyOrders />} />
        </Routes>,
        ["/my-orders"]
      )
    );

    expect(await screen.findByText("SS-DEMO-1")).toBeInTheDocument();
    expect(screen.getByText("Demo (unpaid)")).toBeInTheDocument();
    expect(screen.getByText("Test Mode (simulated)")).toBeInTheDocument();
    expect(screen.getByText("Legacy (unverified)")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Payment Status/i })).toHaveAttribute("href", "/payment/status/pay-1");
  });
});
