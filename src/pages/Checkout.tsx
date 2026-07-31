import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCart } from "@/context/CartContext";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { API_BASE_URL } from "@/config";

const Checkout = () => {
  const { items, total, clearCart } = useCart();
  const navigate = useNavigate();
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);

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
    if (!user || items.length === 0) return;
    console.log("ORDER ITEMS:", items);
    setPlacing(true);

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/orders`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
          body: JSON.stringify({
            items: items.map((item) => ({
              id: item.id,
              name: item.name,
              quantity: item.quantity,
              price: item.price,
            })),
            total,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to place order");
      }

      setOrderPlaced(true);
      clearCart();
      toast.success("Order placed successfully!");
    } catch (err: any) {
      toast.error(err.message);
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
          <h2 className="font-serif text-3xl text-gold mb-2">Order Confirmed!</h2>
          <p className="text-muted-foreground mb-6">
            Your order has been placed. We'll start preparing your beverages right away!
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

            {/* UPI QR Code */}
            <div className="bg-card rounded-2xl p-6 shadow-lg gold-border text-center">
              <h3 className="font-serif text-xl text-gold mb-4">Pay via UPI</h3>
              <div className="bg-white rounded-xl p-4 inline-block mb-4">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(
                    `upi://pay?pa=sipandsoothe@upi&pn=Sip%26Soothe&am=${total}&cu=INR&tn=Order%20Payment`
                  )}`}
                  alt="UPI QR Code"
                  className="w-56 h-56"
                />
              </div>
              <p className="text-muted-foreground text-sm mb-1">
                Scan with any UPI app (GPay, PhonePe, Paytm)
              </p>
              <p className="text-gold font-semibold text-lg">Amount: ₹{total}</p>
            </div>

            {/* Confirm */}
            <button
              onClick={handlePlaceOrder}
              disabled={placing}
              className="w-full py-4 rounded-full bg-gradient-to-r from-gold to-gold-light text-primary-foreground font-semibold text-lg gold-glow hover:-translate-y-0.5 transition-all duration-300 disabled:opacity-50"
            >
              {placing ? "Placing Order..." : "Confirm & Place Order"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default Checkout;
