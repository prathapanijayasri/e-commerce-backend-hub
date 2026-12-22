import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCart } from "@/context/CartContext";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { API_BASE_URL } from "@/config";

const Checkout = () => {
  const { items, total, totalInMinorUnits, clearCart, refreshCart, syncCartAfterLogin, inventoryNote, isSyncing, syncError } = useCart();
  const navigate = useNavigate();
  const [user, setUser] = useState<{ token: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const idempotencyKeyRef = useRef<string>(
    `chk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );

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

  const handlePlaceOrder = async () => {
    if (!user || items.length === 0 || isSyncing) return;
    if (syncError) {
      toast.error(syncError);
      return;
    }
    setPlacing(true);

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/orders`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("token")}`,
            "Idempotency-Key": idempotencyKeyRef.current,
          },
          body: JSON.stringify({
            items: items.map((item) => ({
              id: item.id,
              quantity: item.quantity,
            })),
            expectedTotalInMinorUnits: totalInMinorUnits,
          }),
        }
      );

      const data = await response.json();

      if (response.status === 401) {
        localStorage.removeItem("token");
        toast.error("Session expired. Please login again.");
        navigate("/auth");
        return;
      }

      if (response.status === 409 && data.code === "PRICE_CHANGED") {
        await refreshCart();
        idempotencyKeyRef.current = `chk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        toast.error(data.message || "Prices changed. Please review and confirm your updated total.");
        return;
      }

      if (!response.ok) {
        throw new Error(data.message || "Failed to place order");
      }

      setOrderPlaced(true);
      clearCart();
      toast.success("Demo order placed (no real payment charged)!");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to place order");
    } finally {
      setPlacing(false);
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
            {/* Order Summary */}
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
                <span className="text-cream">Total</span>
                <span className="text-gold">₹{total}</span>
              </div>
            </div>

            {/* Demo Payment Notice (Real payment gateway not integrated yet) */}
            <div className="bg-card rounded-2xl p-6 shadow-lg gold-border text-center">
              <div className="inline-block px-3 py-1 rounded-full bg-gold/20 border border-gold/40 text-gold text-xs font-semibold tracking-wider uppercase mb-3">
                Demo Mode · No Real Payment
              </div>
              <h3 className="font-serif text-xl text-gold mb-2">Payment Disabled in Demo</h3>
              <p className="text-muted-foreground text-sm mb-3">
                Real online payments (UPI/Razorpay/Stripe) are not enabled yet. Do not transfer money.
                Placing this order saves it as a <span className="text-cream font-medium">demo_unpaid</span> test order
                and deducts only from isolated demo inventory.
              </p>
              <p className="text-muted-foreground text-xs mb-3">{inventoryNote}</p>
              <p className="text-gold font-semibold text-lg">Estimated Total: ₹{total}</p>
            </div>

            {isSyncing && (
              <div role="status" className="bg-gold/10 border border-gold/30 rounded-xl px-4 py-3 text-center text-sm text-gold">
                Syncing your cart… Please wait a moment before placing your order.
              </div>
            )}

            {syncError && !isSyncing && (
              <div role="alert" className="bg-destructive/15 border border-destructive/40 rounded-xl px-4 py-3 text-center text-sm text-destructive space-y-2">
                <p>{syncError}</p>
                <button
                  type="button"
                  onClick={() => void syncCartAfterLogin()}
                  className="px-4 py-1.5 rounded-full bg-gold text-primary-foreground text-xs font-semibold"
                >
                  Retry Cart Sync
                </button>
              </div>
            )}

            {/* Confirm */}
            <button
              onClick={handlePlaceOrder}
              disabled={placing || isSyncing || Boolean(syncError)}
              className="w-full py-4 rounded-full bg-gradient-to-r from-gold to-gold-light text-primary-foreground font-semibold text-lg gold-glow hover:-translate-y-0.5 transition-all duration-300 disabled:opacity-50"
            >
              {isSyncing
                ? "Syncing Cart..."
                : placing
                ? "Placing Demo Order..."
                : "Place Demo Order (No Payment)"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default Checkout;
