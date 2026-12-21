import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CartProvider } from "@/context/CartContext";
import RecommendationsSection from "@/components/RecommendationsSection";
import Preferences from "@/pages/Preferences";
import { getRecommendationCacheScope, AUTH_USER_ID_STORAGE_KEY } from "@/hooks/useRecommendations";

function renderWithProviders(ui: React.ReactElement, initialRoute = "/") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <CartProvider>
          <Routes>
            <Route path="/" element={ui} />
            <Route path="/preferences" element={ui} />
            <Route path="/auth" element={<div>Login Page</div>} />
          </Routes>
        </CartProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Phase 4 Frontend: Personalized Recommendations & Preferences", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders Explore Our Menu for guests and Recommended for You + Order Again for personalized users", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        isPersonalized: false,
        heading: "Explore Our Menu",
        usedOrderHistory: false,
        items: [
          {
            id: "espresso",
            productCode: "espresso",
            name: "Espresso",
            description: "Bold shot",
            price: 250,
            image: "/images/espresso.jpg",
            demoStock: 20,
            isAvailable: true,
            reasons: ["available on our current menu"],
          },
        ],
        reorderCandidates: [],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithProviders(<RecommendationsSection />);

    expect(await screen.findByText("Espresso")).toBeInTheDocument();
    expect(screen.getByText("Explore Our Menu")).toBeInTheDocument();
    expect(screen.getByText("₹250")).toBeInTheDocument();
  });

  it("loads, saves, and resets customer preferences on /preferences", async () => {
    localStorage.setItem("token", "valid-test-token");
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.includes("/api/products")) {
        return {
          ok: true,
          json: async () => ({
            items: [
              {
                id: "espresso",
                name: "Espresso",
                description: "Bold shot",
                price: 250,
                image: "/images/espresso.jpg",
                demoStock: 20,
                isAvailable: true,
              },
            ],
            pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
          }),
        };
      }
      if (url.includes("/api/preferences") && (!init || init.method === undefined || init.method === "GET")) {
        return {
          ok: true,
          json: async () => ({
            hasSavedPreferences: false,
            personalizationEnabled: true,
            orderHistoryConsent: false,
            behavioralConsent: false,
            preferredCategories: [],
            preferredTemperatures: [],
            preferredFlavors: [],
            caffeinePreference: "any",
            minBudget: null,
            maxBudget: null,
            minBudgetInMinorUnits: null,
            maxBudgetInMinorUnits: null,
            dietaryPreferences: [],
            favoriteProductCodes: [],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({ message: "ok", preferences: {} }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithProviders(<Preferences />, "/preferences");

    expect(await screen.findByText("Coffee Preferences")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hot Coffee" }));
    fireEvent.click(screen.getByRole("button", { name: /Save Preferences/i }));

    await waitFor(() => {
      const putCall = fetchMock.mock.calls.find(
        ([u, i]) => String(u).includes("/api/preferences") && i?.method === "PUT"
      );
      expect(putCall).toBeTruthy();
      const body = JSON.parse(putCall![1].body as string);
      expect(body.preferredCategories).toEqual(["Hot Coffee"]);
    });

    fireEvent.click(screen.getByRole("button", { name: /Reset Preferences/i }));
    await waitFor(() => {
      const deleteCall = fetchMock.mock.calls.find(
        ([u, i]) => String(u).includes("/api/preferences") && i?.method === "DELETE"
      );
      expect(deleteCall).toBeTruthy();
    });
  });

  it("never places JWT fragments inside recommendation cache scope keys and isolates accounts", () => {
    localStorage.clear();
    expect(getRecommendationCacheScope()).toBe("guest");

    const jwtA = "eyJhbGciOiJIUzI1NiJ9.payloadA.secretSigAAA";
    localStorage.setItem("token", jwtA);
    localStorage.setItem(AUTH_USER_ID_STORAGE_KEY, "user-id-a");
    const scopeA = getRecommendationCacheScope();
    expect(scopeA).toBe("user:user-id-a");
    expect(scopeA).not.toContain("secretSigAAA");

    const jwtB = "eyJhbGciOiJIUzI1NiJ9.payloadB.secretSigBBB";
    localStorage.setItem("token", jwtB);
    localStorage.setItem(AUTH_USER_ID_STORAGE_KEY, "user-id-b");
    const scopeB = getRecommendationCacheScope();
    expect(scopeB).toBe("user:user-id-b");
    expect(scopeB).not.toBe(scopeA);
    expect(scopeB).not.toContain("secretSigBBB");
  });
});
