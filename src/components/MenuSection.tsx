import { menuItems } from "@/data/menuItems";
import MenuCard from "./MenuCard";
import VoiceOrder from "./VoiceOrder";

const MenuSection = () => {
  return (
    <section id="menu" className="py-20 px-4 max-w-7xl mx-auto">
      <h2 className="font-serif text-4xl md:text-5xl text-center text-gold mb-4 relative">
        Our Menu
        <span className="block w-24 h-0.5 bg-gradient-to-r from-transparent via-gold to-transparent mx-auto mt-3" />
      </h2>
      <p className="text-center text-muted-foreground mb-12 max-w-lg mx-auto">
        Carefully crafted beverages for every mood and moment
      </p>

      {/* Voice Ordering */}
      <div className="max-w-md mx-auto mb-12">
        <VoiceOrder />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {menuItems.map((item) => (
          <MenuCard key={item.id} item={item} />
        ))}
      </div>
    </section>
  );
};

export default MenuSection;
