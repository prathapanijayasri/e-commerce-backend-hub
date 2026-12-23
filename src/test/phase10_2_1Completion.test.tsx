import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CartProvider } from "@/context/CartContext";
import Preferences from "@/pages/Preferences";
import ChatBot from "@/components/ChatBot";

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

describe("Phase 10.2.1 — Preferences & AI Unavailable Regression", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads Preferences with opt-in consent defaulting to false, saves, and resets", async () => {
    localStorage.setItem("token", "pref-jwt");
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.includes("/api/products")) {
        return { ok: true, status: 200, json: async () => ({ items: [] }) };
      }
      if (url.includes("/api/preferences") && init?.method === "PUT") {
        return { ok: true, status: 200, json: async () => ({ message: "Saved" }) };
      }
      if (url.includes("/api/preferences") && init?.method === "DELETE") {
        return { ok: true, status: 200, json: async () => ({ message: "Reset" }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          personalizationEnabled: true,
          orderHistoryConsent: false,
          behavioralConsent: false,
          preferredCategories: [],
          preferredTemperatures: [],
          preferredFlavors: [],
          caffeinePreference: "any",
          minBudget: null,
          maxBudget: null,
          favoriteProductCodes: [],
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      wrap(
        <Routes>
          <Route path="/preferences" element={<Preferences />} />
        </Routes>,
        ["/preferences"]
      )
    );

    const historyToggle = await screen.findByLabelText(/Allow order-history analysis/i);
    expect(historyToggle).not.toBeChecked();

    fireEvent.click(historyToggle);
    fireEvent.click(screen.getByRole("button", { name: /Hot Coffee/i }));
    fireEvent.click(screen.getByRole("button", { name: /Save Preferences/i }));

    await waitFor(() => {
      const putCalls = fetchMock.mock.calls.filter(([u, i]) => String(u).includes("/api/preferences") && i?.method === "PUT");
      expect(putCalls).toHaveLength(1);
      const body = JSON.parse(putCalls[0][1].body as string);
      expect(body.orderHistoryConsent).toBe(true);
      expect(body.preferredCategories).toContain("Hot Coffee");
    });

    fireEvent.click(screen.getByRole("button", { name: /Reset Preferences/i }));
    await waitFor(() => {
      expect(historyToggle).not.toBeChecked();
    });
  });

  it("surfaces sanitized HTTP 503 unavailability message inside ChatBot", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        text: async () =>
          JSON.stringify({
            success: false,
            message: "AI assistant is temporarily unavailable in this environment.",
            code: "AI_SERVICE_UNAVAILABLE",
          }),
      })
    );

    render(wrap(<ChatBot />));
    fireEvent.click(screen.getByRole("button", { name: /Open coffee assistant/i }));
    const input = screen.getByPlaceholderText(/Ask for a drink or manage your cart/i);
    fireEvent.change(input, { target: { value: "Recommend coffee" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(
      await screen.findByText(/AI assistant is temporarily unavailable in this environment\./i)
    ).toBeInTheDocument();
  });
});
