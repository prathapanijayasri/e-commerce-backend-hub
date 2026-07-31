import { Minus, Plus, Trash2 } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useNavigate } from "react-router-dom";

const CartSection = () => {
  const { items, total, removeItem, updateQuantity, clearCart } = useCart();
  const navigate = useNavigate();

  return (
    <section id="cart" className="py-20 px-4 max-w-3xl mx-auto">
      <h2 className="font-serif text-4xl md:text-5xl text-center text-gold mb-4 relative">
        Your Order
        <span className="block w-24 h-0.5 bg-gradient-to-r from-transparent via-gold to-transparent mx-auto mt-3" />
      </h2>

      <div className="bg-card rounded-2xl p-6 mt-10 shadow-lg">
        {items.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">Your cart is empty. Add items from the menu above!</p>
        ) : (
          <>
            <ul className="space-y-4 mb-6">
              {items.map((item) => (
                <li key={item.id} className="flex items-center justify-between py-3 border-b border-dashed border-gold/30 last:border-0">
                  <div className="flex items-center gap-3">
                    <img src={item.image} alt={item.name} className="w-12 h-12 rounded-lg object-cover" />
                    <span className="text-cream font-medium">{item.name}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => updateQuantity(item.id, item.quantity - 1)}
                        className="w-7 h-7 rounded-full border border-gold text-cream flex items-center justify-center hover:bg-gold hover:text-primary-foreground transition-colors"
                      >
                        <Minus size={14} />
                      </button>
                      <span className="text-cream w-6 text-center">{item.quantity}</span>
                      <button
                        onClick={() => updateQuantity(item.id, item.quantity + 1)}
                        className="w-7 h-7 rounded-full border border-gold text-cream flex items-center justify-center hover:bg-gold hover:text-primary-foreground transition-colors"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                    <span className="text-gold font-bold w-16 text-right">₹{item.price * item.quantity}</span>
                    <button
                      onClick={() => removeItem(item.id)}
                      className="text-destructive hover:scale-110 transition-transform"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <div className="flex justify-between items-center border-t-2 border-gold pt-4">
              <span className="text-xl font-bold text-cream">Total</span>
              <span className="text-xl font-bold text-gold">₹{total}</span>
            </div>

            <button
              onClick={() => navigate("/checkout")}
              className="w-full mt-6 py-3 rounded-full bg-gradient-to-r from-gold to-gold-light text-primary-foreground font-semibold text-lg gold-glow hover:-translate-y-0.5 transition-all duration-300"
            >
              Proceed to Checkout
            </button>
          </>
        )}
      </div>
    </section>
  );
};

export default CartSection;
