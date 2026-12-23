import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CartProvider } from "@/context/CartContext";
import Navbar from "@/components/Navbar";
import HeroSection from "@/components/HeroSection";
import MenuCard from "@/components/MenuCard";
import AiBaristaShowcase from "@/components/AiBaristaShowcase";
import AboutSection from "@/components/AboutSection";
import Footer from "@/components/Footer";
import type { Product } from "@/types/product";

const sampleEspresso: Product = {
  id: "espresso",
  name: "Espresso",
  description: "A rich, concentrated shot of pure coffee pleasure.",
  category: "Hot Coffee",
  image: "/images/espresso.jpg",
  price: 250,
  priceInMinorUnits: 25000,
  isAvailable: true,
  stock: 50,
  isLowStock: false,
  temperature: "hot",
  caffeineLevel: "high",
};

const outOfStockDrink: Product = {
  ...sampleEspresso,
  id: "matcha",
  name: "Iced Matcha",
  isAvailable: false,
  stock: 0,
};

function wrap(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <CartProvider>{ui}</CartProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Phase 10.1 — Premium Storefront Components", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders accessible Navbar with guest login and mobile Escape dismissal", () => {
    render(wrap(<Navbar />));
    expect(screen.getByRole("navigation", { name: /Primary navigation/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Login/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /View shopping cart/i })).toBeInTheDocument();

    const trigger = screen.getByRole("button", { name: /Open navigation menu/i });
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("renders authenticated Navbar links (My Orders & Preferences)", () => {
    localStorage.setItem("token", "test-jwt");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ items: [] }) }));
    render(wrap(<Navbar />));
    expect(screen.getByRole("link", { name: /My Orders/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Preferences/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Logout/i })).toBeInTheDocument();
  });

  it("renders HeroSection with editorial headline and dual CTAs", () => {
    render(wrap(<HeroSection />));
    expect(screen.getByRole("heading", { name: /Every sip\. A little escape\./i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Explore the Menu/i })).toHaveAttribute("href", "#menu");
    expect(screen.getByRole("link", { name: /Meet Your AI Barista/i })).toHaveAttribute("href", "#ai-barista");
  });

  it("renders MenuCard with details dialog and disabled out-of-stock state", async () => {
    render(
      wrap(
        <>
          <MenuCard item={sampleEspresso} />
          <MenuCard item={outOfStockDrink} />
        </>
      )
    );
    expect(screen.getAllByText("₹250")).toHaveLength(2);
    expect(screen.getByRole("button", { name: /Iced Matcha is out of stock/i })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /View details for Espresso/i }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/₹250 INR/i)).toBeInTheDocument();
    expect(screen.getByText(/high/i)).toBeInTheDocument();
  });

  it("renders AiBaristaShowcase, truthful AboutSection, and multi-column Footer", () => {
    render(
      wrap(
        <>
          <AiBaristaShowcase />
          <AboutSection />
          <Footer />
        </>
      )
    );
    expect(screen.getByRole("heading", { name: /Meet your personal AI Barista/i })).toBeInTheDocument();
    expect(screen.queryByText(/50K\+/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/4\.9/i)).not.toBeInTheDocument();
    expect(screen.getByText(/no real-money payments enabled/i)).toBeInTheDocument();
  });
});
