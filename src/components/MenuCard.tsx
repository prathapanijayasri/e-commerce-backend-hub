import { Plus } from "lucide-react";
import { MenuItem } from "@/data/menuItems";
import { useCart } from "@/context/CartContext";
import { toast } from "sonner";

interface MenuCardProps {
  item: MenuItem;
}

const MenuCard = ({ item }: MenuCardProps) => {
  const { addItem } = useCart();

  const handleAdd = () => {
    addItem(item);
    toast.success(`${item.name} added to cart`);
  };

  return (
    <div className="group relative bg-card rounded-2xl overflow-hidden shadow-lg hover:-translate-y-1 hover:shadow-2xl transition-all duration-300 flex flex-col">
      <div className="relative overflow-hidden h-48">
        <img
          src={item.image}
          alt={item.name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          loading="lazy"
        />
        <button
          onClick={handleAdd}
          className="absolute top-3 right-3 w-10 h-10 rounded-full bg-gold text-primary-foreground flex items-center justify-center opacity-0 scale-75 group-hover:opacity-100 group-hover:scale-100 transition-all duration-300 hover:bg-gold-light"
        >
          <Plus size={20} />
        </button>
      </div>
      <div className="p-5 flex-1 flex flex-col">
        <h3 className="font-serif text-xl text-gold mb-1">{item.name}</h3>
        <p className="text-sm text-muted-foreground mb-3 flex-1">{item.description}</p>
        <p className="text-lg font-bold text-cream">₹{item.price}</p>
      </div>
    </div>
  );
};

export default MenuCard;
