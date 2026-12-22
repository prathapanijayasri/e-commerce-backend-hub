import { useQuery } from "@tanstack/react-query";
import { API_BASE_URL } from "@/config";

export interface PublicPaymentConfig {
  enabled: boolean;
  mode: "test" | "disabled";
  provider: "razorpay";
  currency: "INR";
  reservationTtlMinutes: number;
  webhookConfigured: boolean;
  mockGateway?: boolean;
  notice: string;
  disabledReason: string | null;
}

export interface PaymentRecord {
  paymentId: string;
  orderId: string | null;
  orderNumber: string | null;
  provider: "razorpay";
  mode: "test";
  currency: "INR";
  amountInMinorUnits: number;
  amount: number;
  refundedAmount: number;
  providerOrderId: string | null;
  providerPaymentId: string | null;
  status: string;
  refundStatus: string;
  reservationStatus?: string | null;
  safeFailureReason: string | null;
  reconciliationReason: string | null;
  createdAt: string | null;
  verifiedAt: string | null;
}

function getAccountScope(): string {
  if (typeof window === "undefined") return "guest";
  return localStorage.getItem("sip_and_soothe_user_id") || (localStorage.getItem("token") ? "auth" : "guest");
}

export async function paymentApiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem("token");
  const headers: Record<string, string> = {
    ...(init.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((init.headers as Record<string, string>) || {}),
  };
  const res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string; code?: string };
  if (!res.ok) {
    const err = new Error(data.message || "Payment request failed.") as Error & { status?: number; code?: string };
    err.status = res.status;
    err.code = data.code;
    throw err;
  }
  return data;
}

export function usePaymentConfig() {
  return useQuery({
    queryKey: ["payments", "config"],
    queryFn: () => paymentApiFetch<PublicPaymentConfig>("/api/payments/config"),
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function usePaymentStatus(paymentId?: string) {
  const accountKey = getAccountScope();
  const hasToken = typeof window !== "undefined" && Boolean(localStorage.getItem("token"));
  return useQuery({
    queryKey: ["payments", accountKey, "status", paymentId || ""],
    queryFn: () => paymentApiFetch<{ payment: PaymentRecord }>(`/api/payments/${encodeURIComponent(paymentId || "")}/status`),
    enabled: Boolean(paymentId) && hasToken,
    refetchOnWindowFocus: false,
    retry: false,
    refetchInterval: (query) => {
      if (query.state.error) return false;
      const status = query.state.data?.payment?.status;
      if (!status) return false;
      return ["initiated", "provider_order_created", "authorized"].includes(status) ? 4000 : false;
    },
  });
}

export function useAdminPayments(status = "all") {
  const accountKey = getAccountScope();
  const qs = status && status !== "all" ? `?status=${encodeURIComponent(status)}` : "";
  return useQuery({
    queryKey: ["admin", "payments", accountKey, status],
    queryFn: () =>
      paymentApiFetch<{
        summary: {
          attempts: number;
          capturedCount: number;
          failedCount: number;
          simulatedCapturedValue: number;
          simulatedRefundedValue: number;
          netSimulatedValue: number;
          verifiedRealPaidRevenue: number;
        };
        items: PaymentRecord[];
      }>(`/api/admin/payments${qs}`),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}
