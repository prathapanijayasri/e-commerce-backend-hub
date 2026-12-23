import { AlertTriangle, Coffee, Minus, Plus, RefreshCw, ShoppingBag, Trash2 } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { EmptyState } from "@/components/design-system/FeedbackStates";
import { useNavigate } from "react-router-dom";

const CartSection = () => {
  const { items, total, itemCount, removeItem, updateQuantity, isSyncing, syncError, syncCartAfterLogin } = useCart();
  const navigate = useNavigate();

  const checkoutBlocked = isSyncing || Boolean(syncError);

  return (
    <section id="cart" aria-labelledby="cart-heading" className="py-20 px-4 max-w-4xl mx-auto">
      <div className="text-center max-w-xl mx-auto space-y-2 mb-10">
        <p className="text-xs uppercase tracking-[0.2em] text-primary font-medium">
          Your Bag
        </p>
        <h2 id="cart-heading" className="font-serif text-4xl md:text-5xl font-semibold text-warm-cream">
          Your Order
        </h2>
      </div>

      {isSyncing && (
        <div role="status" className="mb-4 surface-card border-primary/30 px-4 py-3 flex items-center justify-center gap-2 text-xs text-primary">
          <RefreshCw size={14} className="animate-spin" aria-hidden="true" />
          Syncing your cart… Please wait before checking out.
        </div>
      )}

      {syncError && !isSyncing && (
        <div role="alert" className="mb-4 surface-card border-destructive/40 px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-destructive">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle size={15} aria-hidden="true" />
            {syncError}
          </span>
          <button
            type="button"
            onClick={() => void syncCartAfterLogin()}
            className="px-4 py-1.5 rounded-full bg-primary text-primary-foreground font-semibold shrink-0"
          >
            Retry Cart Sync
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState
          title="Your cart is empty"
          description="Explore the menu and add a handcrafted beverage to start your order."
          action={
            <a
              href="#menu"
              onClick={(e) => {
                e.preventDefault();
                document.querySelector("#menu")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90"
            >
              <ShoppingBag size={15} aria-hidden="true" />
              Browse Menu
            </a>
          }
        />
      ) : (
        <div className="surface-card p-6 md:p-8 space-y-6">
          <ul className="divide-y divide-border/70">
            {items.map((item) => (
              <li
                key={item.id}
                className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4 min-w-0">
                  {item.image ? (
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-16 h-16 rounded-xl object-cover shrink-0 bg-secondary"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-secondary flex items-center justify-center text-muted-foreground shrink-0">
                      <Coffee size={20} aria-hidden="true" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="font-serif text-lg font-semibold text-foreground truncate">
                      {item.name}
                    </h3>
                    <p className="text-xs text-muted-foreground numeric-tabular">
                      ₹{item.price} each
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4">
                  <div className="inline-flex items-center gap-2 bg-secondary/60 rounded-full p-1 border border-border">
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.id, item.quantity - 1)}
                      aria-label={`Decrease quantity of ${item.name}`}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-foreground hover:bg-primary hover:text-primary-foreground transition-colors"
                    >
                      <Minus size={14} aria-hidden="true" />
                    </button>
                    <span className="text-sm font-semibold text-foreground w-6 text-center numeric-tabular">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.id, item.quantity + 1)}
                      aria-label={`Increase quantity of ${item.name}`}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-foreground hover:bg-primary hover:text-primary-foreground transition-colors"
                    >
                      <Plus size={14} aria-hidden="true" />
                    </button>
                  </div>

                  <span className="text-base font-semibold text-warm-cream w-20 text-right numeric-tabular">
                    ₹{item.price * item.quantity}
                  </span>

                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    aria-label={`Remove ${item.name} from cart`}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-destructive hover:bg-destructive/15 transition-colors"
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <div className="border-t border-border pt-5 space-y-2">
            <div className="flex justify-between text-sm text-muted-foreground">
              <span>Items</span>
              <span className="numeric-tabular">{itemCount}</span>
            </div>
            <div className="flex justify-between items-center text-xl font-semibold">
              <span className="text-foreground font-serif">Total (INR)</span>
              <span className="text-primary numeric-tabular">₹{total}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Prices and availability are revalidated on the server at checkout.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => document.querySelector("#menu")?.scrollIntoView({ behavior: "smooth" })}
              className="sm:w-1/3 py-3 rounded-full border border-border text-foreground font-medium text-sm hover:bg-secondary transition-colors"
            >
              Continue Shopping
            </button>
            <button
              type="button"
              disabled={checkoutBlocked}
              onClick={() => navigate("/checkout")}
              className="flex-1 py-3 rounded-full bg-primary text-primary-foreground font-semibold text-sm gold-glow hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity"
            >
              {isSyncing ? "Syncing Cart…" : "Proceed to Checkout"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export default CartSection;
