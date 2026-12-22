import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCart } from "@/context/CartContext";
import { toast } from "sonner";
import { AlertTriangle, ArrowLeft, CheckCircle2, CreditCard, ShieldCheck } from "lucide-react";
import { API_BASE_URL } from "@/config";
import { usePaymentConfig, paymentApiFetch } from "@/hooks/usePayments";
import { loadRazorpayCheckoutScript } from "@/lib/razorpayLoader";

type CheckoutMethod = "demo" | "razorpay_test";
type FlowState =
  | "idle"
  | "validating_cart"
  | "creating_payment_order"
  | "loading_gateway"
  | "checkout_open"
  | "verifying_payment"
  | "payment_pending"
  | "payment_success"
  | "payment_failed"
  | "payment_cancelled"
  | "reconciliation_required";

const Checkout = () => {
  const { items, total, totalInMinorUnits, clearCart, refreshCart, syncCartAfterLogin, inventoryNote, isSyncing, syncError } = useCart();
  const navigate = useNavigate();
  const paymentConfig = usePaymentConfig();
  const [user, setUser] = useState<{ token: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [method, setMethod] = useState<CheckoutMethod>("demo");
  const [flowState, setFlowState] = useState<FlowState>("idle");
  const [flowMessage, setFlowMessage] = useState<string | null>(null);
  const [activePaymentId, setActivePaymentId] = useState<string | null>(null);
  const [mockModalOpen, setMockModalOpen] = useState(false);
  const [mockBusy, setMockBusy] = useState(false);
  const [mockAmount, setMockAmount] = useState<number>(0);
  const [mockProviderOrderId, setMockProviderOrderId] = useState<string | null>(null);
  const inFlightRef = useRef(false);
  const idempotencyKeyRef = useRef<string>(
    `chk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );

  const razorpayEnabled = Boolean(paymentConfig.data?.enabled && paymentConfig.data?.mode === "test");
  const isDevMockGateway = import.meta.env.DEV ? paymentConfig.data?.mockGateway === true : false;

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Please login first");
      navigate("/auth");
    } else {
      setUser({ token });
    }
    setLoading(false);
  }, [navigate]);

  useEffect(() => {
    if (!razorpayEnabled && method === "razorpay_test") setMethod("demo");
  }, [razorpayEnabled, method]);

  const rotateKey = () => {
    idempotencyKeyRef.current = `chk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  };

  const handlePlaceOrder = async () => {
    if (!user || items.length === 0 || isSyncing || inFlightRef.current) return;
    if (syncError) {
      toast.error(syncError);
      return;
    }
    inFlightRef.current = true;
    setPlacing(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
          "Idempotency-Key": idempotencyKeyRef.current,
        },
        body: JSON.stringify({
          items: items.map((item) => ({ id: item.id, quantity: item.quantity })),
          expectedTotalInMinorUnits: totalInMinorUnits,
        }),
      });
      const data = await response.json();

      if (response.status === 401) {
        localStorage.removeItem("token");
        toast.error("Session expired. Please login again.");
        navigate("/auth");
        return;
      }
      if (response.status === 409 && data.code === "PRICE_CHANGED") {
        await refreshCart();
        rotateKey();
        toast.error(data.message || "Prices changed. Please review your updated total.");
        return;
      }
      if (!response.ok) throw new Error(data.message || "Failed to place order");

      setOrderPlaced(true);
      clearCart();
      toast.success("Demo order placed (no real payment charged)!");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to place order");
    } finally {
      setPlacing(false);
      inFlightRef.current = false;
    }
  };

  const handleRazorpayTestPayment = async () => {
    if (!user || !razorpayEnabled || items.length === 0 || isSyncing || inFlightRef.current) return;
    if (syncError) {
      toast.error(syncError);
      return;
    }
    inFlightRef.current = true;
    setFlowMessage(null);
    setFlowState("creating_payment_order");

    try {
      const created = await paymentApiFetch<{
        payment: { paymentId: string };
        checkout: { keyId: string; providerOrderId: string; amountInMinorUnits: number; currency: string; name: string; description: string } | null;
      }>("/api/payments/create-order", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKeyRef.current },
        body: JSON.stringify({
          items: items.map((i) => ({ id: i.id, quantity: i.quantity })),
          expectedTotalInMinorUnits: totalInMinorUnits,
        }),
      });

      const paymentId = created.payment.paymentId;
      setActivePaymentId(paymentId);

      if (!created.checkout) {
        setFlowState("reconciliation_required");
        setFlowMessage("We are verifying your payment status. Please do not pay again.");
        navigate(`/payment/status/${paymentId}`);
        return;
      }

      if (import.meta.env.DEV && isDevMockGateway) {
        setMockAmount(created.checkout.amountInMinorUnits / 100);
        setMockProviderOrderId(created.checkout.providerOrderId);
        setMockModalOpen(true);
        setFlowState("checkout_open");
        return;
      }

      setFlowState("loading_gateway");
      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded || typeof window.Razorpay !== "function") {
        setFlowState("payment_failed");
        setFlowMessage("Unable to load Razorpay Checkout script. Please check your connection and retry.");
        inFlightRef.current = false;
        return;
      }

      setFlowState("checkout_open");
      const rzp = new window.Razorpay({
        key: created.checkout.keyId,
        amount: created.checkout.amountInMinorUnits,
        currency: created.checkout.currency,
        name: created.checkout.name,
        description: created.checkout.description,
        order_id: created.checkout.providerOrderId,
        theme: { color: "#C8A96A" },
        modal: {
          ondismiss: () => {
            inFlightRef.current = false;
            setFlowState("payment_cancelled");
            setFlowMessage("Checkout popup closed. Please check payment status before retrying.");
          },
        },
        handler: (resp) => {
          void (async () => {
            setFlowState("verifying_payment");
            try {
              const verified = await paymentApiFetch<{ payment: { status: string }; reconciliationRequired?: boolean }>(
                "/api/payments/verify",
                {
                  method: "POST",
                  body: JSON.stringify({
                    paymentId,
                    razorpay_order_id: resp.razorpay_order_id,
                    razorpay_payment_id: resp.razorpay_payment_id,
                    razorpay_signature: resp.razorpay_signature,
                  }),
                }
              );
              if (verified.payment.status === "captured") {
                setFlowState("payment_success");
                clearCart();
                toast.success("Simulated Test Mode payment verified!");
              } else {
                setFlowState(verified.reconciliationRequired ? "reconciliation_required" : "payment_pending");
              }
              navigate(`/payment/status/${paymentId}`);
            } catch {
              setFlowState("reconciliation_required");
              navigate(`/payment/status/${paymentId}`);
            } finally {
              inFlightRef.current = false;
            }
          })();
        },
      });

      rzp.on("payment.failed", (failure) => {
        inFlightRef.current = false;
        setFlowState("payment_failed");
        setFlowMessage(failure?.error?.description || "Simulated test payment failed. Your cart is preserved.");
      });

      rzp.open();
    } catch (err: unknown) {
      inFlightRef.current = false;
      const e = err as Error & { status?: number; code?: string };
      if (e.status === 401) {
        localStorage.removeItem("token");
        navigate("/auth");
        return;
      }
      if (e.status === 409 && e.code === "PRICE_CHANGED") {
        await refreshCart();
        rotateKey();
        setFlowState("idle");
        toast.error(e.message);
        return;
      }
      setFlowState(e.code === "RECONCILIATION_REQUIRED" ? "reconciliation_required" : "payment_failed");
      setFlowMessage(e.message || "Unable to initialize simulated payment.");
    }
  };

  const handleMockOutcome = async (outcome: "success" | "pending" | "failed" | "dismiss") => {
    if (!import.meta.env.DEV || !isDevMockGateway || !activePaymentId || mockBusy) return;
    if (outcome === "dismiss") {
      setMockModalOpen(false);
      inFlightRef.current = false;
      rotateKey();
      setFlowState("payment_cancelled");
      setFlowMessage("Mock checkout dismissed. Your cart is preserved.");
      return;
    }

    setMockBusy(true);
    try {
      const sim = await paymentApiFetch<{
        outcome: string;
        razorpay_order_id?: string;
        razorpay_payment_id?: string;
        razorpay_signature?: string;
        error?: { description?: string };
      }>("/api/dev/mock-razorpay/simulate", {
        method: "POST",
        body: JSON.stringify({ paymentId: activePaymentId, outcome }),
      });

      if (sim.outcome === "failed") {
        setMockModalOpen(false);
        inFlightRef.current = false;
        rotateKey();
        setFlowState("payment_failed");
        setFlowMessage(sim.error?.description || "Simulated test payment failed. Your cart is preserved.");
        return;
      }

      setMockModalOpen(false);
      setFlowState("verifying_payment");
      const verified = await paymentApiFetch<{ payment: { status: string }; reconciliationRequired?: boolean }>(
        "/api/payments/verify",
        {
          method: "POST",
          body: JSON.stringify({
            paymentId: activePaymentId,
            razorpay_order_id: sim.razorpay_order_id,
            razorpay_payment_id: sim.razorpay_payment_id,
            razorpay_signature: sim.razorpay_signature,
          }),
        }
      );
      if (verified.payment.status === "captured") {
        setFlowState("payment_success");
        clearCart();
        toast.success("Mocked Test Mode payment verified by backend!");
      } else {
        setFlowState(verified.reconciliationRequired ? "reconciliation_required" : "payment_pending");
      }
      navigate(`/payment/status/${activePaymentId}`);
    } catch (err: unknown) {
      setMockModalOpen(false);
      setFlowState("reconciliation_required");
      setFlowMessage(err instanceof Error ? err.message : "Unable to verify simulated payment.");
    } finally {
      setMockBusy(false);
      inFlightRef.current = false;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-coffee flex items-center justify-center">
        <p className="text-cream text-lg">Loading...</p>
      </div>
    );
  }

  if (orderPlaced) {
    return (
      <div className="min-h-screen bg-gradient-coffee flex items-center justify-center px-4">
        <div className="bg-card rounded-2xl p-10 shadow-2xl text-center max-w-md gold-border">
          <CheckCircle2 className="w-20 h-20 text-gold mx-auto mb-4" />
          <h2 className="font-serif text-3xl text-gold mb-2">Demo Order Confirmed!</h2>
          <p className="text-muted-foreground mb-6">
            Your demo order has been recorded with status <strong className="text-cream">demo (unpaid)</strong>. No real payment was charged.
          </p>
          <button
            onClick={() => navigate("/")}
            className="px-8 py-3 rounded-full bg-gradient-to-r from-gold to-gold-light text-primary-foreground font-semibold gold-glow hover:-translate-y-0.5 transition-all duration-300"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  const busy = placing || ["creating_payment_order", "loading_gateway", "verifying_payment"].includes(flowState);
  const razorpayUnavailable = method === "razorpay_test" && !razorpayEnabled;
  const submitDisabled = busy || isSyncing || Boolean(syncError) || razorpayUnavailable;
  const disabledReason = isSyncing
    ? "Waiting for cart synchronization to finish before checkout."
    : syncError
    ? "Cart sync failed. Click 'Retry Cart Sync' above before placing your order."
    : busy
    ? "Order or payment verification is already in progress."
    : razorpayUnavailable
    ? paymentConfig.data?.disabledReason || "Razorpay Test Mode is disabled by server configuration."
    : null;

  return (
    <div className="min-h-screen bg-gradient-coffee px-4 py-10">
      <div className="max-w-2xl mx-auto">
        <button onClick={() => navigate("/")} className="text-muted-foreground hover:text-gold flex items-center gap-2 mb-6 transition-colors">
          <ArrowLeft size={18} /> Back to Menu
        </button>

        <h1 className="font-serif text-4xl text-gold mb-8 text-center">Checkout</h1>

        {items.length === 0 ? (
          <div className="bg-card rounded-2xl p-8 text-center gold-border">
            <p className="text-muted-foreground">Your cart is empty.</p>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="bg-card rounded-2xl p-6 shadow-lg gold-border">
              <h3 className="font-serif text-xl text-gold mb-4">Order Summary</h3>
              <ul className="space-y-3 mb-4">
                {items.map((item) => (
                  <li key={item.id} className="flex justify-between text-cream">
                    <span>{item.name} × {item.quantity}</span>
                    <span className="text-gold font-semibold">₹{item.price * item.quantity}</span>
                  </li>
                ))}
              </ul>
              <div className="border-t border-gold/30 pt-3 flex justify-between text-xl font-bold">
                <span className="text-cream">Total (INR)</span>
                <span className="text-gold">₹{total}</span>
              </div>
            </div>

            <div className="bg-card rounded-2xl p-6 shadow-lg gold-border space-y-4">
              <h3 className="font-serif text-xl text-gold">Payment Option</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Checkout payment options">
                <button
                  type="button"
                  role="radio"
                  aria-checked={method === "demo"}
                  onClick={() => { setMethod("demo"); setFlowMessage(null); }}
                  className={`p-4 rounded-xl border text-left ${method === "demo" ? "border-gold bg-gold/10" : "border-border bg-secondary/40"}`}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-cream">
                    <ShieldCheck size={16} className="text-gold" /> Demo Checkout
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">Saves as demo_unpaid. Always available.</p>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={method === "razorpay_test"}
                  disabled={!razorpayEnabled}
                  onClick={() => { setMethod("razorpay_test"); setFlowMessage(null); }}
                  className={`p-4 rounded-xl border text-left disabled:opacity-50 disabled:cursor-not-allowed ${method === "razorpay_test" ? "border-gold bg-gold/10" : "border-border bg-secondary/40"}`}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-cream">
                    <CreditCard size={16} className="text-gold" /> Razorpay Test Payment
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {razorpayEnabled
                      ? "Simulated payment only."
                      : paymentConfig.data?.disabledReason || "Disabled in current server configuration."}
                  </p>
                </button>
              </div>

              {method === "razorpay_test" && razorpayEnabled ? (
                <div className="rounded-xl bg-gold/10 border border-gold/35 p-4 text-center space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gold">
                    Test Mode — simulated payment only. No real money will be charged.
                  </p>
                  <p className="text-xs text-muted-foreground">{inventoryNote}</p>
                </div>
              ) : (
                <div className="rounded-xl bg-secondary/50 border border-border p-4 text-center space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gold">Demo Mode · No Real Payment</p>
                  <p className="text-xs text-muted-foreground">
                    Saves as <span className="text-cream font-medium">demo_unpaid</span> and deducts only from demo inventory.
                  </p>
                  <p className="text-xs text-muted-foreground">{inventoryNote}</p>
                </div>
              )}
            </div>

            {flowMessage && (
              <div role="alert" className="bg-amber-500/10 border border-amber-400/35 rounded-xl px-4 py-3 text-sm text-amber-200 flex items-start gap-2">
                <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-400" />
                <div className="space-y-2">
                  <p>{flowMessage}</p>
                  {activePaymentId && (
                    <button
                      type="button"
                      onClick={() => navigate(`/payment/status/${activePaymentId}`)}
                      className="px-3 py-1 rounded-full bg-gold text-primary-foreground text-xs font-semibold"
                    >
                      Check Payment Status
                    </button>
                  )}
                </div>
              </div>
            )}

            {isSyncing && (
              <div role="status" className="bg-gold/10 border border-gold/30 rounded-xl px-4 py-3 text-center text-sm text-gold">
                Syncing your cart… Please wait a moment before placing your order.
              </div>
            )}

            {syncError && !isSyncing && (
              <div role="alert" className="bg-destructive/15 border border-destructive/40 rounded-xl px-4 py-3 text-center text-sm text-destructive space-y-2">
                <p>{syncError}</p>
                <button type="button" onClick={() => void syncCartAfterLogin()} className="px-4 py-1.5 rounded-full bg-gold text-primary-foreground text-xs font-semibold">
                  Retry Cart Sync
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={method === "razorpay_test" && razorpayEnabled ? handleRazorpayTestPayment : handlePlaceOrder}
              disabled={submitDisabled}
              aria-describedby={disabledReason ? "checkout-disabled-reason" : undefined}
              className="w-full py-4 rounded-full bg-gradient-to-r from-gold to-gold-light text-primary-foreground font-semibold text-lg gold-glow hover:-translate-y-0.5 transition-all duration-300 disabled:opacity-50"
            >
              {isSyncing
                ? "Syncing Cart..."
                : flowState === "creating_payment_order"
                ? "Creating Test Payment..."
                : flowState === "loading_gateway"
                ? "Loading Razorpay..."
                : flowState === "verifying_payment"
                ? "Verifying Payment..."
                : placing
                ? "Placing Demo Order..."
                : method === "razorpay_test" && razorpayEnabled
                ? `Pay ₹${total} (Test Mode)`
                : "Place Demo Order (No Payment)"}
            </button>
            {disabledReason && (
              <p id="checkout-disabled-reason" role="status" className="text-center text-xs text-muted-foreground">
                {disabledReason}
              </p>
            )}
          </div>
        )}
      </div>

      {import.meta.env.DEV && isDevMockGateway && mockModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Isolated Mock Razorpay Checkout"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center px-4"
        >
          <div className="bg-card rounded-2xl p-6 max-w-md w-full gold-border shadow-2xl space-y-4 text-center">
            <div className="inline-block px-3 py-1 rounded-full bg-gold/15 border border-gold/40 text-gold text-[10px] font-semibold uppercase tracking-wider">
              Dev Mock Only — 0 External Razorpay Requests
            </div>
            <h2 className="font-serif text-2xl text-gold">Simulated Razorpay Test Checkout</h2>
            <p className="text-sm text-muted-foreground">
              Amount: <strong className="text-cream">₹{mockAmount} INR</strong>
              {mockProviderOrderId ? ` · Order ${mockProviderOrderId}` : ""}
            </p>
            <p className="text-xs text-muted-foreground">
              Success and Pending send a real HMAC-signed payload to <code className="text-gold">/api/payments/verify</code>.
            </p>
            <div className="grid grid-cols-1 gap-2 pt-2">
              <button
                type="button"
                disabled={mockBusy}
                onClick={() => void handleMockOutcome("success")}
                className="w-full py-2.5 rounded-full bg-gradient-to-r from-gold to-gold-light text-primary-foreground font-semibold text-sm disabled:opacity-50"
              >
                Simulate Success (Captured)
              </button>
              <button
                type="button"
                disabled={mockBusy}
                onClick={() => void handleMockOutcome("pending")}
                className="w-full py-2.5 rounded-full bg-secondary border border-gold/30 text-cream font-medium text-sm disabled:opacity-50"
              >
                Simulate Pending (Authorized)
              </button>
              <button
                type="button"
                disabled={mockBusy}
                onClick={() => void handleMockOutcome("failed")}
                className="w-full py-2.5 rounded-full bg-destructive/20 border border-destructive/40 text-destructive font-medium text-sm disabled:opacity-50"
              >
                Simulate Failure
              </button>
              <button
                type="button"
                disabled={mockBusy}
                onClick={() => void handleMockOutcome("dismiss")}
                className="w-full py-2 rounded-full text-muted-foreground hover:text-cream text-xs"
              >
                Dismiss Checkout
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Checkout;
