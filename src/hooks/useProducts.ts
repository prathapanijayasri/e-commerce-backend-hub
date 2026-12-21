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

export function useProducts(params: UseProductsParams = {}) {
  return useQuery<ProductsResponse, Error>({
    queryKey: ["products", params],
    queryFn: () => fetchProducts(params),
    staleTime: 60_000,
  });
}
