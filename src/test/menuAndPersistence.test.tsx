import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CartProvider } from "@/context/CartContext";
import MenuSection from "@/components/MenuSection";
import MenuCard from "@/components/MenuCard";
import { parseVoiceOrders } from "@/lib/voiceOrderParser";
import { Product } from "@/types/product";

const SAMPLE_PRODUCTS: Product[] = [
  {
    id: "espresso",
    productCode: "espresso",
    name: "Espresso",
    description: "Bold shot",
    category: "Hot Coffee",
    price: 250,
    priceInMinorUnits: 25000,
    image: "/images/espresso.jpg",
    stock: 10,
    demoStock: 10,
    isAvailable: true,
    status: "active",
  },
  {
    id: "cold-brew",
    productCode: "cold-brew",
    name: "Cold Brew",
    description: "12-hour brew",
    category: "Cold Beverages",
    price: 425,
    priceInMinorUnits: 42500,
    image: "/images/cold-brew.jpg",
    stock: 0,
    demoStock: 0,
    isAvailable: true,
    status: "active",
  },
];

function renderWithProviders(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <CartProvider>{ui}</CartProvider>
    </QueryClientProvider>
  );
}

describe("Phase 2 Frontend: Dynamic Menu, Persistence & Out-of-Stock", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads products dynamically and shows out-of-stock indicator for unavailable items", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        items: SAMPLE_PRODUCTS,
        pagination: { page: 1, limit: 50, total: 2, totalPages: 1 },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithProviders(<MenuSection />);

    expect(await screen.findByText("Espresso")).toBeInTheDocument();
    expect(screen.getByText("Cold Brew")).toBeInTheDocument();
    expect(screen.getByText("Out of Stock")).toBeInTheDocument();

    const disabledBtn = screen.getByRole("button", { name: /Cold Brew is out of stock/i });
    expect(disabledBtn).toBeDisabled();
  });

  it("shows error state and retry button when product API fails", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue({
        ok: false,
        json: async () => ({ message: "Database temporarily down" }),
      });
    vi.stubGlobal("fetch", fetchMock);

    renderWithProviders(<MenuSection />);

    expect(await screen.findByText("Unable to load our menu", {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByText("Database temporarily down")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
  });

  it("persists guest cart in localStorage and handles corrupted JSON safely", async () => {
    localStorage.setItem("sip_and_soothe_guest_cart", "{bad json!!!");
    renderWithProviders(<MenuCard item={SAMPLE_PRODUCTS[0]} />);

    // Corrupted JSON was safely cleared
    await waitFor(() => {
      expect(localStorage.getItem("sip_and_soothe_guest_cart")).toBe("[]");
    });

    fireEvent.click(screen.getByRole("button", { name: /Add Espresso to cart/i }));

    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem("sip_and_soothe_guest_cart") || "[]");
      expect(stored).toHaveLength(1);
      expect(stored[0].id).toBe("espresso");
      expect(stored[0].quantity).toBe(1);
    });
  });

  it("rejects out-of-stock products in voice order parser", () => {
    const result = parseVoiceOrders("two cold brew", SAMPLE_PRODUCTS);
    expect(result.orders).toHaveLength(0);
    expect(result.rejected).toHaveLength(1);
    expect(result.rejected[0].item.id).toBe("cold-brew");
    expect(result.rejected[0].reason).toMatch(/out of stock/i);
  });
});
