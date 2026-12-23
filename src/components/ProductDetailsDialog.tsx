import { useState } from "react";
import { Coffee } from "lucide-react";
import { Product, isProductOrderable } from "@/types/product";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface ProductDetailsDialogProps {
  item: Product;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: () => void;
}

const ProductDetailsDialog = ({
  item,
  open,
  onOpenChange,
  onAdd,
}: ProductDetailsDialogProps) => {
  const [imgError, setImgError] = useState(false);
  const orderable = isProductOrderable(item);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-card text-foreground border-border sm:max-w-md">
        <DialogHeader>
          {item.category && (
            <p className="text-[11px] uppercase tracking-[0.16em] text-primary font-medium">
              {item.category}
            </p>
          )}
          <DialogTitle className="font-serif text-2xl text-foreground">
            {item.name}
          </DialogTitle>
          <DialogDescription className="text-muted-foreground">
            {item.description}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="aspect-[16/10] w-full overflow-hidden rounded-xl bg-secondary">
            {imgError || !item.image ? (
              <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                <Coffee size={36} aria-hidden="true" />
              </div>
            ) : (
              <img
                src={item.image}
                alt={item.name}
                onError={() => setImgError(true)}
                className="w-full h-full object-cover"
              />
            )}
          </div>

          <dl className="grid grid-cols-2 gap-3 text-sm bg-secondary/40 rounded-xl p-3.5 border border-border/60">
            <div>
              <dt className="text-xs text-muted-foreground">Price</dt>
              <dd className="font-semibold text-warm-cream numeric-tabular">
                ₹{item.price} INR
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Availability</dt>
              <dd className="font-medium text-foreground">
                {orderable ? (item.isLowStock ? "Low stock" : "Available") : "Out of Stock"}
              </dd>
            </div>
            {item.temperature && (
              <div>
                <dt className="text-xs text-muted-foreground">Served</dt>
                <dd className="capitalize text-foreground">{item.temperature}</dd>
              </div>
            )}
            {item.caffeineLevel && (
              <div>
                <dt className="text-xs text-muted-foreground">Caffeine</dt>
                <dd className="capitalize text-foreground">{item.caffeineLevel}</dd>
              </div>
            )}
          </dl>

          <button
            type="button"
            onClick={() => {
              onAdd();
              if (orderable) onOpenChange(false);
            }}
            disabled={!orderable}
            className="w-full py-3 rounded-full bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity"
          >
            {orderable
              ? `Add ${item.name} to Cart — ₹${item.price}`
              : "Currently Out of Stock"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ProductDetailsDialog;
