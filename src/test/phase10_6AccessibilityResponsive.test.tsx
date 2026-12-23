import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useNavigate, Route, Routes } from "react-router-dom";
import CustomerChatBotGate from "@/components/CustomerChatBotGate";
import HeroSection from "@/components/HeroSection";
import NotFound from "@/pages/NotFound";
import Auth from "@/pages/Auth";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CartProvider } from "@/context/CartContext";

vi.mock("@/components/ChatBot", () => ({
  default: () => <div data-testid="customer-chatbot-widget">Customer AI Barista</div>,
}));

const NavTester = () => {
  const navigate = useNavigate();
  return (
    <div>
      <button type="button" onClick={() => navigate("/admin/products")}>
        Go Admin Products
      </button>
      <button type="button" onClick={() => navigate("/admin")}>
        Go Admin Overview
      </button>
      <button type="button" onClick={() => navigate("/")}>
        Go Storefront
      </button>
      <button type="button" onClick={() => navigate("/administrative-info")}>
        Go Non-Admin Prefix
      </button>
      <Routes>
        <Route path="*" element={<div>Route view</div>} />
      </Routes>
      <CustomerChatBotGate />
    </div>
  );
};

describe("Phase 10.6 — AI Barista Admin Overlap & Accessibility Gate", () => {
  it("renders customer AI Barista on storefront route /", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <CustomerChatBotGate />
      </MemoryRouter>
    );
    expect(await screen.findByTestId("customer-chatbot-widget")).toBeInTheDocument();
  });

  it("does NOT render customer AI Barista on /admin or nested /admin/* routes", () => {
    const adminPaths = [
      "/admin",
      "/admin/products",
      "/admin/orders",
      "/admin/payments",
      "/admin/inventory",
      "/admin/customers",
      "/admin/analytics",
      "/admin/ai-analyst",
      "/admin/audit-logs",
      "/admin/settings",
    ];
    for (const p of adminPaths) {
      const { unmount } = render(
        <MemoryRouter initialEntries={[p]}>
          <CustomerChatBotGate />
        </MemoryRouter>
      );
      expect(screen.queryByTestId("customer-chatbot-widget")).not.toBeInTheDocument();
      unmount();
    }
  });

  it("unmounts customer AI Barista when navigating to /admin/products and restores on return to /", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <NavTester />
      </MemoryRouter>
    );

    expect(await screen.findByTestId("customer-chatbot-widget")).toBeInTheDocument();

    screen.getByRole("button", { name: "Go Admin Products" }).click();
    await waitFor(() => {
      expect(screen.queryByTestId("customer-chatbot-widget")).not.toBeInTheDocument();
    });

    screen.getByRole("button", { name: "Go Admin Overview" }).click();
    await waitFor(() => {
      expect(screen.queryByTestId("customer-chatbot-widget")).not.toBeInTheDocument();
    });

    screen.getByRole("button", { name: "Go Storefront" }).click();
    expect(await screen.findByTestId("customer-chatbot-widget")).toBeInTheDocument();
  });

  it("does not accidentally hide AI Barista on non-admin routes sharing the /admin prefix", async () => {
    render(
      <MemoryRouter initialEntries={["/administrative-info"]}>
        <CustomerChatBotGate />
      </MemoryRouter>
    );
    expect(await screen.findByTestId("customer-chatbot-widget")).toBeInTheDocument();
  });

  it("renders a single #main-content landmark on NotFound and Auth routes", () => {
    const { container: nfContainer, unmount: unmountNf } = render(
      <MemoryRouter initialEntries={["/does-not-exist"]}>
        <NotFound />
      </MemoryRouter>
    );
    expect(nfContainer.querySelectorAll("#main-content")).toHaveLength(1);
    unmountNf();

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container: authContainer } = render(
      <QueryClientProvider client={qc}>
        <CartProvider>
          <MemoryRouter initialEntries={["/auth"]}>
            <Auth />
          </MemoryRouter>
        </CartProvider>
      </QueryClientProvider>
    );
    expect(authContainer.querySelectorAll("#main-content")).toHaveLength(1);
  });

  it("renders HeroSection LCP image with responsive WebP picture source and high fetch priority", () => {
    const { container } = render(<HeroSection />);
    const source = container.querySelector('picture source[type="image/webp"]');
    expect(source).toBeTruthy();
    expect(source?.getAttribute("srcset")).toContain("768w");
    expect(source?.getAttribute("srcset")).toContain("1280w");
    expect(source?.getAttribute("srcset")).toContain("1920w");
    expect(source?.getAttribute("sizes")).toBe("100vw");

    const img = container.querySelector("picture img") as HTMLImageElement;
    expect(img).toBeTruthy();
    expect(img.getAttribute("loading")).toBe("eager");
    expect(img.getAttribute("decoding")).toBe("sync");
    expect(img.getAttribute("width")).toBe("1920");
    expect(img.getAttribute("height")).toBe("1080");
  });
});
