import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCart } from "@/context/CartContext";
import { toast } from "sonner";
import { AlertTriangle, ArrowLeft, CheckCircle2, CreditCard, ShieldCheck } from "lucide-react";
import { API_BASE_URL } from "@/config";
import { usePaymentConfig, paymentApiFetch } from "@/hooks/usePayments";
import { loadRazorpayCheckoutScript } from "@/lib/razorpayLoader";
import { EmptyState, LoadingState, PageHeading } from "@/components/design-system/FeedbackStates";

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
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-background flex items-center justify-center px-4 focus:outline-none">
        <div className="max-w-md w-full">
          <LoadingState label="Preparing checkout…" />
        </div>
      </main>
    );
  }

  if (orderPlaced) {
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-background flex items-center justify-center px-4 focus:outline-none">
        <div className="surface-card p-10 text-center max-w-md space-y-4">
          <CheckCircle2 className="w-16 h-16 text-primary mx-auto" aria-hidden="true" />
          <h1 className="font-serif text-3xl font-semibold text-foreground">Demo Order Confirmed!</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Your demo order has been recorded with status <strong className="text-warm-cream">demo (unpaid)</strong>. No real payment was charged.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate("/my-orders")}
              className="px-6 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90"
            >
              View My Orders
            </button>
            <button
              type="button"
              onClick={() => navigate("/")}
              className="px-6 py-2.5 rounded-full border border-border text-foreground text-sm font-medium hover:bg-secondary"
            >
              Back to Home
            </button>
          </div>
        </div>
      </main>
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
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-10 md:py-14 focus:outline-none">
      <div className="max-w-5xl mx-auto space-y-8">
        <PageHeading
          title="Checkout"
          description="Review your beverages and confirm your demo order. No real money is charged."
          action={
            <button
              type="button"
              onClick={() => navigate("/")}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-border text-sm text-foreground hover:bg-secondary transition-colors"
            >
              <ArrowLeft size={15} aria-hidden="true" />
              Back to Menu
            </button>
          }
        />

        {items.length === 0 ? (
          <EmptyState
            title="Your cart is empty"
            description="Add a handcrafted drink from the menu before checking out."
            action={
              <button
                type="button"
                onClick={() => navigate("/")}
                className="px-6 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90"
              >
                Browse Menu
              </button>
            }
          />
        ) : (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-6">
              <div className="surface-card p-6 space-y-4">
                <h2 className="font-serif text-xl font-semibold text-foreground">Payment Option</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Checkout payment options">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={method === "demo"}
                    onClick={() => { setMethod("demo"); setFlowMessage(null); }}
                    className={`p-4 rounded-xl border text-left transition-colors ${method === "demo" ? "border-primary bg-primary/10" : "border-border bg-secondary/40 hover:border-primary/40"}`}
                  >
                    <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                      <ShieldCheck size={16} className="text-primary" aria-hidden="true" /> Demo Checkout
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">Saves as demo_unpaid. Always available.</p>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={method === "razorpay_test"}
                    disabled={!razorpayEnabled}
                    onClick={() => { setMethod("razorpay_test"); setFlowMessage(null); }}
                    className={`p-4 rounded-xl border text-left transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${method === "razorpay_test" ? "border-primary bg-primary/10" : "border-border bg-secondary/40 hover:border-primary/40"}`}
                  >
                    <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                      <CreditCard size={16} className="text-primary" aria-hidden="true" /> Razorpay Test Payment
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {razorpayEnabled
                        ? "Simulated payment only."
                        : paymentConfig.data?.disabledReason || "Disabled in current server configuration."}
                    </p>
                  </button>
                </div>

                {method === "razorpay_test" && razorpayEnabled ? (
                  <div className="rounded-xl bg-primary/10 border border-primary/35 p-4 text-center space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                      Test Mode — simulated payment only. No real money will be charged.
                    </p>
                    <p className="text-xs text-muted-foreground">{inventoryNote}</p>
                  </div>
                ) : (
                  <div className="rounded-xl bg-secondary/50 border border-border p-4 text-center space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-primary">Demo Mode · No Real Payment</p>
                    <p className="text-xs text-muted-foreground">
                      Saves as <span className="text-foreground font-medium">demo_unpaid</span> and deducts only from demo inventory.
                    </p>
                    <p className="text-xs text-muted-foreground">{inventoryNote}</p>
                  </div>
                )}
              </div>

              {flowMessage && (
                <div role="alert" className="bg-warning/10 border border-warning/35 rounded-xl px-4 py-3 text-sm text-warm-cream flex items-start gap-2">
                  <AlertTriangle size={16} className="shrink-0 mt-0.5 text-warning" aria-hidden="true" />
                  <div className="space-y-2">
                    <p>{flowMessage}</p>
                    {activePaymentId && (
                      <button
                        type="button"
                        onClick={() => navigate(`/payment/status/${activePaymentId}`)}
                        className="px-3 py-1 rounded-full bg-primary text-primary-foreground text-xs font-semibold"
                      >
                        Check Payment Status
                      </button>
                    )}
                  </div>
                </div>
              )}

              {isSyncing && (
                <div role="status" className="bg-primary/10 border border-primary/30 rounded-xl px-4 py-3 text-center text-sm text-primary">
                  Syncing your cart… Please wait a moment before placing your order.
                </div>
              )}

              {syncError && !isSyncing && (
                <div role="alert" className="bg-destructive/15 border border-destructive/40 rounded-xl px-4 py-3 text-center text-sm text-destructive space-y-2">
                  <p>{syncError}</p>
                  <button type="button" onClick={() => void syncCartAfterLogin()} className="px-4 py-1.5 rounded-full bg-primary text-primary-foreground text-xs font-semibold">
                    Retry Cart Sync
                  </button>
                </div>
              )}
            </div>

            <aside className="lg:col-span-5 surface-card p-6 space-y-5 lg:sticky lg:top-8">
              <h2 className="font-serif text-xl font-semibold text-foreground">Order Summary</h2>
              <ul className="space-y-3 text-sm">
                {items.map((item) => (
                  <li key={item.id} className="flex justify-between text-foreground gap-3">
                    <span>
                      {item.name} × <span className="numeric-tabular">{item.quantity}</span>
                    </span>
                    <span className="text-warm-cream font-medium numeric-tabular shrink-0">
                      ₹{item.price * item.quantity}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="border-t border-border pt-4 flex justify-between items-baseline">
                <span className="text-base font-medium text-foreground">Total (INR)</span>
                <span className="text-2xl font-semibold text-primary numeric-tabular">₹{total}</span>
              </div>

              <button
                type="button"
                onClick={method === "razorpay_test" && razorpayEnabled ? handleRazorpayTestPayment : handlePlaceOrder}
                disabled={submitDisabled}
                aria-describedby={disabledReason ? "checkout-disabled-reason" : undefined}
                className="w-full py-3.5 rounded-full bg-primary text-primary-foreground font-semibold text-base gold-glow hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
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
            </aside>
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
          <div className="surface-card p-6 max-w-md w-full gold-border shadow-2xl space-y-4 text-center">
            <div className="inline-block px-3 py-1 rounded-full bg-primary/15 border border-primary/40 text-primary text-[10px] font-semibold uppercase tracking-wider">
              Dev Mock Only — 0 External Razorpay Requests
            </div>
            <h2 className="font-serif text-2xl text-foreground">Simulated Razorpay Test Checkout</h2>
            <p className="text-sm text-muted-foreground">
              Amount: <strong className="text-warm-cream numeric-tabular">₹{mockAmount} INR</strong>
              {mockProviderOrderId ? ` · Order ${mockProviderOrderId}` : ""}
            </p>
            <p className="text-xs text-muted-foreground">
              Success and Pending send a real HMAC-signed payload to <code className="text-primary">/api/payments/verify</code>.
            </p>
            <div className="grid grid-cols-1 gap-2 pt-2">
              <button
                type="button"
                disabled={mockBusy}
                onClick={() => void handleMockOutcome("success")}
                className="w-full py-2.5 rounded-full bg-primary text-primary-foreground font-semibold text-sm disabled:opacity-50"
              >
                Simulate Success (Captured)
              </button>
              <button
                type="button"
                disabled={mockBusy}
                onClick={() => void handleMockOutcome("pending")}
                className="w-full py-2.5 rounded-full bg-secondary border border-primary/30 text-foreground font-medium text-sm disabled:opacity-50"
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
                className="w-full py-2 rounded-full text-muted-foreground hover:text-foreground text-xs"
              >
                Dismiss Checkout
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

export default Checkout;
