import { useQuery } from "@tanstack/react-query";
import { API_BASE_URL } from "@/config";
import { ProductsResponse } from "@/types/product";

export interface UseProductsParams {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  available?: boolean;
  sort?: "price_asc" | "price_desc" | "name_asc" | "name_desc" | "newest";
  page?: number;
  limit?: number;
}

export function buildProductsUrl(params: UseProductsParams = {}): string {
  const query = new URLSearchParams();
  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.category && params.category !== "all") query.set("category", params.category);
  if (params.minPrice !== undefined) query.set("minPrice", String(params.minPrice));
  if (params.maxPrice !== undefined) query.set("maxPrice", String(params.maxPrice));
  if (params.available !== undefined) query.set("available", String(params.available));
  if (params.sort) query.set("sort", params.sort);
  if (params.page !== undefined) query.set("page", String(params.page));
  if (params.limit !== undefined) query.set("limit", String(params.limit));

  const qs = query.toString();
  return `${API_BASE_URL}/api/products${qs ? `?${qs}` : ""}`;
}

export async function fetchProducts(params: UseProductsParams = {}): Promise<ProductsResponse> {
  const res = await fetch(buildProductsUrl(params));
  const data = (await res.json()) as ProductsResponse & { message?: string };

  if (!res.ok) {
    throw new Error(data.message || "Failed to load menu products");
  }

  return data;
}

function normalizeParams(params: UseProductsParams = {}): UseProductsParams {
  const normalized: UseProductsParams = {};
  if (params.search?.trim()) normalized.search = params.search.trim();
  if (params.category && params.category !== "all") normalized.category = params.category;
  if (params.minPrice !== undefined) normalized.minPrice = params.minPrice;
  if (params.maxPrice !== undefined) normalized.maxPrice = params.maxPrice;
  if (params.available !== undefined) normalized.available = params.available;
  if (params.sort) normalized.sort = params.sort;
  if (params.page !== undefined) normalized.page = params.page;
  if (params.limit !== undefined) normalized.limit = params.limit;
  return normalized;
}

export function useProducts(params: UseProductsParams = {}) {
  const normalized = normalizeParams(params);
  return useQuery<ProductsResponse, Error>({
    queryKey: ["products", normalized],
    queryFn: () => fetchProducts(normalized),
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
}
