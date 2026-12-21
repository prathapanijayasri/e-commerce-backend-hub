import { Link } from "react-router-dom";
import { Sparkles, Plus, RotateCcw, Heart, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { useRecommendations, RecommendedProduct } from "@/hooks/useRecommendations";
import { useCart } from "@/context/CartContext";
import { isProductOrderable } from "@/types/product";

const RecommendationsSection = () => {
  const { data, isLoading, isError } = useRecommendations(4);
  const { addItem } = useCart();
  const isLoggedIn = typeof window !== "undefined" && Boolean(localStorage.getItem("token"));

  if (isError) return null;

  const handleAdd = (item: RecommendedProduct) => {
    if (!isProductOrderable(item)) {
      toast.error(`${item.name} is currently out of stock.`);
      return;
    }
    addItem(item, 1);
    toast.success(`${item.name} added to cart`);
  };

  return (
    <section id="recommendations" className="pt-16 pb-6 px-4 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h2 className="font-serif text-3xl md:text-4xl text-gold flex items-center gap-2">
            <Sparkles size={26} />
            {data?.heading || "Explore Our Menu"}
          </h2>
          <p className="text-muted-foreground text-sm mt-1">
            {data?.isPersonalized
              ? "Tailored from your saved preferences and availability"
              : "Discover freshly brewed favorites available right now"}
          </p>
        </div>

        {isLoggedIn && (
          <Link
            to="/preferences"
            className="inline-flex items-center gap-2 text-xs px-4 py-2 rounded-full border border-gold/40 text-gold hover:bg-gold hover:text-primary-foreground transition-colors self-start sm:self-auto"
          >
            <SlidersHorizontal size={14} /> Manage Preferences
          </Link>
        )}
      </div>

      {isLoading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-card rounded-2xl h-64 animate-pulse" />
          ))}
        </div>
      )}

      {!isLoading && data && data.items.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {data.items.map((item) => {
            const orderable = isProductOrderable(item);
            return (
              <div
                key={item.id}
                className="bg-card rounded-2xl overflow-hidden shadow-lg border border-gold/15 flex flex-col hover:-translate-y-1 transition-all duration-300"
              >
                <div className="relative h-40 overflow-hidden">
                  <img
                    src={item.image}
                    alt={item.name}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  {item.isFavorite && (
                    <span
                      className="absolute top-2.5 left-2.5 w-7 h-7 rounded-full bg-background/80 flex items-center justify-center text-gold"
                      aria-label="Favorite drink"
                    >
                      <Heart size={14} fill="currentColor" />
                    </span>
                  )}
                </div>
                <div className="p-4 flex-1 flex flex-col">
                  <h3 className="font-serif text-lg text-gold leading-tight">{item.name}</h3>
                  <p className="text-xs text-muted-foreground mt-1 flex-1">
                    {item.reasons && item.reasons.length > 0
                      ? item.reasons.join(" · ")
                      : item.description}
                  </p>
                  <div className="flex items-center justify-between mt-3">
                    <span className="text-cream font-bold">₹{item.price}</span>
                    <button
                      onClick={() => handleAdd(item)}
                      disabled={!orderable}
                      aria-label={`Add recommended ${item.name} to cart`}
                      className="px-3 py-1.5 rounded-full text-xs font-semibold bg-gold text-primary-foreground hover:bg-gold-light disabled:opacity-40 flex items-center gap-1"
                    >
                      <Plus size={13} /> {orderable ? "Add" : "Out of Stock"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Optional Order Again section (strictly from real order history with consent) */}
      {!isLoading && data && data.reorderCandidates && data.reorderCandidates.length > 0 && (
        <div className="mt-10 pt-6 border-t border-gold/15">
          <h3 className="font-serif text-2xl text-gold flex items-center gap-2 mb-4">
            <RotateCcw size={20} /> Order Again
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {data.reorderCandidates.map((item) => (
              <div
                key={`reorder-${item.id}`}
                className="flex items-center gap-3 p-3 rounded-xl bg-card border border-gold/15"
              >
                <img
                  src={item.image}
                  alt={item.name}
                  className="w-12 h-12 rounded-lg object-cover flex-shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-cream text-sm font-semibold truncate">{item.name}</p>
                  <p className="text-gold text-xs">₹{item.price} · current price</p>
                </div>
                <button
                  onClick={() => handleAdd(item)}
                  disabled={!isProductOrderable(item)}
                  aria-label={`Reorder ${item.name}`}
                  className="px-2.5 py-1 rounded-full text-xs font-medium border border-gold/40 text-gold hover:bg-gold hover:text-primary-foreground disabled:opacity-40"
                >
                  Add
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

export default RecommendationsSection;
