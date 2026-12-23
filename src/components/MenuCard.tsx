import { lazy, Suspense, useRef, useState } from "react";
import { Coffee, Info, Plus } from "lucide-react";
import { Product, isProductOrderable } from "@/types/product";
import { useCart } from "@/context/CartContext";
import { toast } from "sonner";

const ProductDetailsDialog = lazy(() => import("./ProductDetailsDialog"));

interface MenuCardProps {
  item: Product;
}

const MenuCard = ({ item }: MenuCardProps) => {
  const { addItem } = useCart();
  const [imgError, setImgError] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const orderable = isProductOrderable(item);

  const handleAdd = () => {
    if (!orderable) {
      toast.error(`${item.name} is currently out of stock.`);
      return;
    }
    addItem(item);
    toast.success(`${item.name} added to cart`);
  };

  const handleOpenChange = (open: boolean) => {
    setDetailsOpen(open);
    if (!open) {
      window.setTimeout(() => {
        triggerRef.current?.focus();
      }, 0);
    }
  };

  return (
    <>
      <article
        className={`group surface-card overflow-hidden flex flex-col transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/45 ${
          !orderable ? "opacity-80" : ""
        }`}
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-secondary">
          {imgError || !item.image ? (
            <div className="w-full h-full flex items-center justify-center text-muted-foreground">
              <Coffee size={32} aria-hidden="true" />
            </div>
          ) : (
            <img
              src={item.image}
              alt={item.name}
              onError={() => setImgError(true)}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              loading="lazy"
              decoding="async"
            />
          )}

          {!orderable ? (
            <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-destructive text-destructive-foreground text-[11px] font-semibold">
              Out of Stock
            </span>
          ) : item.isLowStock ? (
            <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-warning/90 text-warning-foreground text-[11px] font-semibold">
              Low stock
            </span>
          ) : null}
        </div>

        <div className="p-5 flex-1 flex flex-col gap-3">
          <div className="space-y-1 flex-1">
            {item.category && (
              <p className="text-[11px] uppercase tracking-[0.14em] text-primary font-medium">
                {item.category}
              </p>
            )}
            <h3 className="font-serif text-xl font-semibold text-foreground leading-snug">
              {item.name}
            </h3>
            <p className="text-sm text-muted-foreground line-clamp-2 leading-relaxed">
              {item.description}
            </p>
          </div>

          <div className="pt-3 border-t border-border/60 flex items-center justify-between gap-2">
            <p className="text-lg font-semibold text-warm-cream numeric-tabular">
              ₹{item.price}
            </p>

            <div className="flex items-center gap-2">
              <button
                ref={triggerRef}
                type="button"
                onClick={() => setDetailsOpen(true)}
                aria-label={`View details for ${item.name}`}
                className="w-9 h-9 rounded-full border border-border text-muted-foreground hover:text-foreground hover:border-primary/50 flex items-center justify-center transition-colors"
              >
                <Info size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleAdd}
                disabled={!orderable}
                aria-label={orderable ? `Add ${item.name} to cart` : `${item.name} is out of stock`}
                className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full text-xs font-semibold transition-colors ${
                  orderable
                    ? "bg-primary text-primary-foreground hover:opacity-90"
                    : "bg-secondary text-muted-foreground cursor-not-allowed"
                }`}
              >
                <Plus size={14} aria-hidden="true" />
                Add
              </button>
            </div>
          </div>
        </div>
      </article>

      {detailsOpen && (
        <Suspense
          fallback={
            <div role="status" className="fixed bottom-4 right-4 z-50 px-4 py-2 rounded-full bg-card border border-border text-xs text-muted-foreground shadow-lg">
              Loading product details…
            </div>
          }
        >
          <ProductDetailsDialog
            item={item}
            open={detailsOpen}
            onOpenChange={handleOpenChange}
            onAdd={handleAdd}
          />
        </Suspense>
      )}
    </>
  );
};

export default MenuCard;
