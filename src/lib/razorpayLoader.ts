export interface RazorpayCallbackPayload {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  theme?: { color?: string };
  modal?: { ondismiss?: () => void };
  handler: (payload: RazorpayCallbackPayload) => void;
}

export interface RazorpayCheckoutInstance {
  open: () => void;
  on: (event: string, cb: (payload: { error?: { description?: string } }) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => RazorpayCheckoutInstance;
  }
}

const SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
let pendingPromise: Promise<boolean> | null = null;

/**
 * Lazy-loads the official Razorpay Standard Checkout script ONLY on demand.
 * Never loaded on storefront homepage; deduplicates concurrent calls.
 */
export function loadRazorpayCheckoutScript(timeoutMs = 10000): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (typeof window.Razorpay === "function") return Promise.resolve(true);
  if (pendingPromise) return pendingPromise;

  pendingPromise = new Promise<boolean>((resolve) => {
    const timer = window.setTimeout(() => {
      pendingPromise = null;
      resolve(false);
    }, timeoutMs);

    const finish = (ok: boolean) => {
      window.clearTimeout(timer);
      if (!ok) pendingPromise = null;
      resolve(ok);
    };

    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", () => finish(typeof window.Razorpay === "function"), { once: true });
      existing.addEventListener("error", () => finish(false), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.crossOrigin = "anonymous";
    script.onload = () => finish(typeof window.Razorpay === "function");
    script.onerror = () => finish(false);
    document.body.appendChild(script);
  });

  return pendingPromise;
}
