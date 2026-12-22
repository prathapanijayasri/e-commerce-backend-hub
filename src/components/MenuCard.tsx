import { Plus } from "lucide-react";
import { Product, isProductOrderable } from "@/types/product";
import { useCart } from "@/context/CartContext";
import { toast } from "sonner";

interface MenuCardProps {
  item: Product;
}

const MenuCard = ({ item }: MenuCardProps) => {
  const { addItem } = useCart();
  const orderable = isProductOrderable(item);

  const handleAdd = () => {
    if (!orderable) {
      toast.error(`${item.name} is currently out of stock.`);
      return;
    }
    addItem(item);
    toast.success(`${item.name} added to cart`);
  };

  return (
    <div
      className={`group relative bg-card rounded-2xl overflow-hidden shadow-lg hover:-translate-y-1 hover:shadow-2xl transition-all duration-300 flex flex-col ${
        !orderable ? "opacity-75" : ""
      }`}
    >
      <div className="relative overflow-hidden h-48">
        <img
          src={item.image}
          alt={item.name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          loading="lazy"
          decoding="async"
        />

        {!orderable && (
          <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-destructive text-destructive-foreground text-xs font-semibold shadow">
            Out of Stock
          </span>
        )}

        <button
          onClick={handleAdd}
          disabled={!orderable}
          aria-label={orderable ? `Add ${item.name} to cart` : `${item.name} is out of stock`}
          className={`absolute top-3 right-3 w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 ${
            orderable
              ? "bg-gold text-primary-foreground opacity-100 md:opacity-0 md:scale-75 md:group-hover:opacity-100 md:group-hover:scale-100 hover:bg-gold-light"
              : "bg-secondary text-muted-foreground cursor-not-allowed opacity-80"
          }`}
        >
          <Plus size={20} />
        </button>
      </div>
      <div className="p-5 flex-1 flex flex-col">
        <h3 className="font-serif text-xl text-gold mb-1">{item.name}</h3>
        <p className="text-sm text-muted-foreground mb-3 flex-1">{item.description}</p>
        <div className="flex items-center justify-between">
          <p className="text-lg font-bold text-cream">₹{item.price}</p>
          {orderable && item.isLowStock && (
            <span className="text-xs text-gold/90">Low stock</span>
          )}
        </div>
      </div>
    </div>
  );
};

export default MenuCard;
