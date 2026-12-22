import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { adminFetch, buildQueryString, getAdminAccountKey } from "./useAdminApi";
import { Product } from "@/types/product";

export interface AdminMeResponse {
  administrator: { id: string; name: string; email: string; role: string };
  businessTimezone: string;
  version: string;
}

export interface AdminDashboardResponse {
  dateRange: { range: string; start: string; end: string; timezone: string };
  metrics: {
    totalOrders: number;
    demoOrders: number;
    legacyOrders?: number;
    verifiedPaidOrders: number;
    verifiedRevenue: number;
    demoOrderValue: number;
    legacyOrderValue?: number;
    totalCustomers: number;
    activeCanonicalProducts: number;
    archivedProducts: number;
    lowStockProducts: number;
    outOfStockProducts: number;
  };
  ordersByStatus: Array<{ status: string; count: number }>;
  recentOrders: Array<{
    _id: string;
    orderNumber: string;
    customer: { id: string; name: string; email: string } | null;
    itemCount: number;
    total: number;
    paymentStatus: string;
    status: string;
    inventoryPool: string;
    createdAt: string;
  }>;
  mostOrderedProducts: Array<{
    productCode: string;
    name: string;
    quantity: number;
    verifiedRevenue: number;
    demoOrderValue: number;
  }>;
}

function shouldRetryAdminQuery(failureCount: number, error: unknown): boolean {
  const status = (error as { status?: number })?.status;
  if (status === 401 || status === 403 || status === 404) return false;
  return failureCount < 1;
}

export function useAdminMe() {
  const accountKey = getAdminAccountKey();
  const hasToken = typeof window !== "undefined" && Boolean(localStorage.getItem("token"));
  return useQuery({
    queryKey: ["admin", accountKey, "me"],
    queryFn: () => adminFetch<AdminMeResponse>("/api/admin/me"),
    enabled: hasToken,
    retry: false,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  });
}

export function useAdminDashboard(params: { range: string; startDate?: string; endDate?: string }) {
  const accountKey = getAdminAccountKey();
  const qs = buildQueryString(params);
  return useQuery({
    queryKey: ["admin", accountKey, "dashboard", qs],
    queryFn: () => adminFetch<AdminDashboardResponse>(`/api/admin/dashboard${qs}`),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    retry: shouldRetryAdminQuery,
    refetchOnWindowFocus: false,
  });
}

export interface AdminProductsParams {
  search?: string;
  category?: string;
  status?: string;
  stockFilter?: string;
  page?: number;
  limit?: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export function useAdminProducts(params: AdminProductsParams) {
  const accountKey = getAdminAccountKey();
  const qs = buildQueryString({ ...params });
  return useQuery({
    queryKey: ["admin", accountKey, "products", qs],
    queryFn: () => adminFetch<PaginatedResponse<Product & { status?: string; demoStock?: number; lowStockThreshold?: number; productCode?: string }>>(`/api/admin/products${qs}`),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}

function useInvalidateAdminScopes() {
  const qc = useQueryClient();
  return (scopes: string[], includeStorefront = false) => {
    const accountKey = getAdminAccountKey();
    for (const scope of scopes) {
      void qc.invalidateQueries({ queryKey: ["admin", accountKey, scope] });
    }
    if (includeStorefront) {
      void qc.invalidateQueries({ queryKey: ["products"] });
      void qc.invalidateQueries({ queryKey: ["recommendations"] });
    }
  };
}

export function useAdminCreateProduct() {
  const invalidate = useInvalidateAdminScopes();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      adminFetch<Product>("/api/admin/products", { method: "POST", body: JSON.stringify(payload) }),
    onSuccess: () => invalidate(["products", "inventory", "dashboard", "audit-logs"], true),
  });
}

export function useAdminUpdateProduct() {
  const invalidate = useInvalidateAdminScopes();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      adminFetch<Product>(`/api/admin/products/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => invalidate(["products", "inventory", "dashboard", "audit-logs"], true),
  });
}

export function useAdminArchiveProduct() {
  const invalidate = useInvalidateAdminScopes();
  return useMutation({
    mutationFn: ({ id, archived, reason }: { id: string; archived: boolean; reason?: string }) =>
      adminFetch<Product>(`/api/admin/products/${encodeURIComponent(id)}/archive`, {
        method: "PATCH",
        body: JSON.stringify({ archived, reason }),
      }),
    onSuccess: () => invalidate(["products", "inventory", "dashboard", "audit-logs"], true),
  });
}

export interface AdminInventoryItem {
  id: string;
  productCode: string;
  name: string;
  category: string;
  merchantStock: number;
  demoStock: number;
  lowStockThreshold: number;
  isAvailable: boolean;
  status: string;
  updatedAt: string;
}

export interface AdminInventoryMovement {
  _id: string;
  productCode: string;
  inventoryPool: string;
  quantityChange: number;
  previousStock: number;
  newStock: number;
  reason: string;
  note: string;
  actor: { id: string; name: string } | null;
  createdAt: string;
}

export function useAdminInventory() {
  const accountKey = getAdminAccountKey();
  return useQuery({
    queryKey: ["admin", accountKey, "inventory"],
    queryFn: () => adminFetch<{ items: AdminInventoryItem[] }>("/api/admin/inventory"),
  });
}

export function useAdminMovements(productCode?: string) {
  const accountKey = getAdminAccountKey();
  const qs = buildQueryString({ productCode, limit: 30 });
  return useQuery({
    queryKey: ["admin", accountKey, "inventory-movements", qs],
    queryFn: () => adminFetch<PaginatedResponse<AdminInventoryMovement>>(`/api/admin/inventory/movements${qs}`),
  });
}

export function useAdminAdjustStock() {
  const invalidate = useInvalidateAdminScopes();
  return useMutation({
    mutationFn: (payload: {
      productCode: string;
      inventoryPool: "merchant" | "demo";
      mode: "increase" | "decrease" | "set";
      quantity: number;
      reason: string;
      idempotencyKey?: string;
    }) =>
      adminFetch("/api/admin/inventory/adjustments", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: () =>
      invalidate(["inventory", "inventory-movements", "products", "dashboard", "audit-logs"], true),
  });
}

export interface AdminOrderItem {
  _id: string;
  orderNumber: string;
  isLegacyOrder?: boolean;
  orderType?: "demo" | "paid" | "legacy" | string;
  customer: { id: string; name: string; email: string } | null;
  items: Array<{ id: string; name: string; quantity: number; price: number; lineTotal?: number }>;
  itemCount?: number;
  total: number;
  paymentStatus: string;
  inventoryPool: string;
  status: string;
  statusVersion?: number;
  allowedNextStatuses: string[];
  restockedAt: string | null;
  statusHistory: Array<{ status: string; changedAt: string; note?: string }>;
  createdAt: string;
}

export function useAdminOrders(params: { search?: string; status?: string; orderType?: string; page?: number; limit?: number }) {
  const accountKey = getAdminAccountKey();
  const qs = buildQueryString({ ...params });
  return useQuery({
    queryKey: ["admin", accountKey, "orders", qs],
    queryFn: () => adminFetch<PaginatedResponse<AdminOrderItem>>(`/api/admin/orders${qs}`),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}

export function useAdminUpdateOrderStatus() {
  const invalidate = useInvalidateAdminScopes();
  return useMutation({
    mutationFn: ({
      id,
      status,
      note,
      expectedStatusVersion,
    }: {
      id: string;
      status: string;
      note?: string;
      expectedStatusVersion?: number;
    }) =>
      adminFetch<AdminOrderItem>(`/api/admin/orders/${encodeURIComponent(id)}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          note,
          ...(typeof expectedStatusVersion === "number" ? { expectedStatusVersion } : {}),
        }),
      }),
    onSuccess: () => invalidate(["orders", "inventory", "dashboard", "analytics", "audit-logs"], false),
  });
}

export interface AdminCustomerItem {
  id: string;
  name: string;
  email: string;
  registeredAt: string;
  orderCount: number;
  demoOrderCount: number;
  verifiedPaidOrderCount: number;
  verifiedSpending: number;
  lastOrderAt: string | null;
}

export function useAdminCustomers(params: { search?: string; page?: number; limit?: number }) {
  const accountKey = getAdminAccountKey();
  const qs = buildQueryString({ ...params });
  return useQuery({
    queryKey: ["admin", accountKey, "customers", qs],
    queryFn: () => adminFetch<PaginatedResponse<AdminCustomerItem>>(`/api/admin/customers${qs}`),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}

export interface AdminAnalyticsResponse {
  dateRange: { range: string; start: string; end: string; timezone: string };
  summary: {
    verifiedPaidOrders: number;
    verifiedRevenue: number;
    averageVerifiedOrderValue: number;
    demoOrders: number;
    demoOrderValue: number;
  };
  dailyTrends: Array<{ date: string; totalOrders: number; demoOrders: number; verifiedRevenue: number; demoOrderValue: number }>;
  ordersByStatus: Array<{ status: string; count: number }>;
  categoryPerformance: Array<{ category: string; unitsSold: number; verifiedRevenue: number; demoOrderValue: number }>;
  mostOrderedProducts: Array<{ productCode: string; name: string; quantity: number; verifiedRevenue: number; demoOrderValue: number }>;
  registrationTrend: Array<{ date: string; registrations: number }>;
  inventoryOverview: { inStock: number; lowStock: number; outOfStock: number };
}

export function useAdminAnalytics(params: { range: string; startDate?: string; endDate?: string }) {
  const accountKey = getAdminAccountKey();
  const qs = buildQueryString(params);
  return useQuery({
    queryKey: ["admin", accountKey, "analytics", qs],
    queryFn: () => adminFetch<AdminAnalyticsResponse>(`/api/admin/analytics${qs}`),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}

export interface AdminAuditLogItem {
  _id: string;
  administrator: { id: string; name: string; email: string } | null;
  action: string;
  entityType: string;
  entityId: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  reason: string;
  requestId: string;
  createdAt: string;
}

export function useAdminAuditLogs(params: { search?: string; entityType?: string; page?: number; limit?: number }) {
  const accountKey = getAdminAccountKey();
  const qs = buildQueryString({ ...params });
  return useQuery({
    queryKey: ["admin", accountKey, "audit-logs", qs],
    queryFn: () => adminFetch<PaginatedResponse<AdminAuditLogItem>>(`/api/admin/audit-logs${qs}`),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}
