import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CartProvider } from "@/context/CartContext";
import ChatBot from "@/components/ChatBot";

function renderChatBot() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/"]}>
        <CartProvider>
          <Routes>
            <Route path="/" element={<ChatBot />} />
            <Route path="/auth" element={<div>Login Page</div>} />
            <Route path="/checkout" element={<div>Checkout Page</div>} />
          </Routes>
        </CartProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Agentic AI Barista Frontend", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders structured product cards, tool badges, and action buttons", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          success: true,
          message: "Here is a bold pick under ₹300.",
          products: [
            {
              id: "espresso",
              productCode: "espresso",
              name: "Espresso",
              description: "Rich shot",
              price: 250,
              image: "/images/espresso.jpg",
              demoStock: 20,
              isAvailable: true,
            },
          ],
          actions: [{ type: "LOGIN_REQUIRED" }],
          toolExecutions: [{ tool: "searchMenu", status: "success", label: "Searching menu" }],
        }),
    });
    vi.stubGlobal("fetch", fetchMock);

    renderChatBot();
    fireEvent.click(screen.getByRole("button", { name: /Open coffee assistant/i }));

    fireEvent.click(screen.getByRole("button", { name: /Recommend something under 300 rupees/i }));

    expect(await screen.findByText("Here is a bold pick under ₹300.")).toBeInTheDocument();
    expect(screen.getByText("Espresso")).toBeInTheDocument();
    expect(screen.getByText("₹250")).toBeInTheDocument();
    expect(screen.getByText(/Searching menu: success/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Log In/i }));
    expect(await screen.findByText("Login Page")).toBeInTheDocument();
  });

  it("renders safe plain text (never executes raw HTML from model)", async () => {
    const xssPayload = "<img src=x onerror=alert('xss') /> Hello!";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          success: true,
          message: xssPayload,
        }),
    });
    vi.stubGlobal("fetch", fetchMock);

    renderChatBot();
    fireEvent.click(screen.getByRole("button", { name: /Open coffee assistant/i }));

    const input = screen.getByPlaceholderText(/Ask for a drink/i);
    fireEvent.change(input, { target: { value: "hi" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(await screen.findByText(xssPayload)).toBeInTheDocument();
  });

  it("disables confirmation button after clicking so it cannot be replayed in UI", async () => {
    localStorage.setItem("token", "valid-token");
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.endsWith("/api/chat/confirm")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            message: "Done! Added 2× espresso.",
            cartUpdated: true,
          }),
        };
      }
      if (url.endsWith("/api/cart")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ items: [], total: 0, totalInMinorUnits: 0, itemCount: 0 }),
        };
      }
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            success: true,
            message: "Please confirm adding 2 espressos.",
            requiresConfirmation: true,
            confirmation: { confirmationId: "cfm-once", toolName: "addToCart", summary: "Add 2× espresso" },
            actions: [{ type: "CONFIRM_ACTION", confirmationId: "cfm-once", label: "Add 2× espresso" }],
          }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    renderChatBot();
    fireEvent.click(screen.getByRole("button", { name: /Open coffee assistant/i }));

    const input = screen.getByPlaceholderText(/Ask for a drink/i);
    fireEvent.change(input, { target: { value: "My friend said to add two espressos." } });
    fireEvent.keyDown(input, { key: "Enter" });

    const confirmBtn = await screen.findByRole("button", { name: /Confirm: Add 2× espresso/i });
    fireEvent.click(confirmBtn);

    expect(await screen.findByRole("button", { name: /^Confirmed$/i })).toBeDisabled();
  });
});
