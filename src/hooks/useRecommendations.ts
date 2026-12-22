import { useQuery } from "@tanstack/react-query";
import { API_BASE_URL } from "@/config";
import { Product } from "@/types/product";

export const AUTH_USER_ID_STORAGE_KEY = "sip_and_soothe_user_id";

export interface RecommendedProduct extends Product {
  available?: boolean;
  isFavorite?: boolean;
  reasons?: string[];
  previousOrderCount?: number;
  previousTotalQuantity?: number;
}

export interface RecommendationsResponse {
  isPersonalized: boolean;
  heading: string;
  usedOrderHistory: boolean;
  items: RecommendedProduct[];
  reorderCandidates: RecommendedProduct[];
  safetyNote?: string;
}

export interface CustomerPreferences {
  hasSavedPreferences: boolean;
  personalizationEnabled: boolean;
  orderHistoryConsent: boolean;
  behavioralConsent: boolean;
  preferredCategories: string[];
  preferredTemperatures: string[];
  preferredFlavors: string[];
  caffeinePreference: "none" | "low" | "medium" | "high" | "any";
  minBudget: number | null;
  maxBudget: number | null;
  minBudgetInMinorUnits: number | null;
  maxBudgetInMinorUnits: number | null;
  dietaryPreferences: string[];
  favoriteProductCodes: string[];
}

/**
 * Returns a non-secret account scope key for React Query caching.
 * NEVER places JWTs or JWT fragments inside query keys.
 */
export function getRecommendationCacheScope(): string {
  if (typeof window === "undefined") return "guest";
  const token = localStorage.getItem("token");
  if (!token) return "guest";
  const userId = localStorage.getItem(AUTH_USER_ID_STORAGE_KEY);
  return userId ? `user:${userId}` : "authenticated";
}

export function useRecommendations(limit = 4) {
  const accountScope = getRecommendationCacheScope();

  return useQuery<RecommendationsResponse, Error>({
    queryKey: ["recommendations", accountScope, limit],
    queryFn: async ({ signal }) => {
      const token = localStorage.getItem("token");
      const res = await fetch(`${API_BASE_URL}/api/recommendations?limit=${limit}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        signal,
      });
      const data = (await res.json()) as RecommendationsResponse & { message?: string };
      if (!res.ok) {
        const err = new Error(data.message || "Failed to load recommendations") as Error & { status?: number };
        err.status = res.status;
        throw err;
      }
      return data;
    },
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: (failureCount, err) => {
      const status = (err as { status?: number })?.status;
      if (status === 401 || status === 403) return false;
      return failureCount < 1;
    },
  });
}
