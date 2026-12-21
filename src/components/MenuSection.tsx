import { useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { useProducts } from "@/hooks/useProducts";
import MenuCard from "./MenuCard";
import VoiceOrder from "./VoiceOrder";

const CATEGORIES = ["all", "Hot Coffee", "Cold Beverages", "Tea & Specialty"];

const MenuSection = () => {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");

  // Full active menu for VoiceOrder (cached independently by React Query)
  const fullMenuQuery = useProducts({ limit: 50, sort: "name_asc" });

  // Filtered menu for storefront display
  const filteredQuery = useProducts({
    search: search.trim() || undefined,
    category: category === "all" ? undefined : category,
    limit: 50,
    sort: "name_asc",
  });

  const products = filteredQuery.data?.items ?? [];
  const allProducts = fullMenuQuery.data?.items ?? products;

  return (
    <section id="menu" className="py-20 px-4 max-w-7xl mx-auto">
      <h2 className="font-serif text-4xl md:text-5xl text-center text-gold mb-4 relative">
        Our Menu
        <span className="block w-24 h-0.5 bg-gradient-to-r from-transparent via-gold to-transparent mx-auto mt-3" />
      </h2>
      <p className="text-center text-muted-foreground mb-10 max-w-lg mx-auto">
        Carefully crafted beverages for every mood and moment
      </p>

      {/* Voice Ordering */}
      <div className="max-w-md mx-auto mb-10">
        <VoiceOrder products={allProducts} />
      </div>

      {/* Search & Category Filter */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-10">
        <div className="flex flex-wrap justify-center gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-all duration-200 ${
                category === cat
                  ? "bg-gradient-to-r from-gold to-gold-light text-primary-foreground shadow-md"
                  : "bg-card text-cream border border-gold/20 hover:border-gold/60"
              }`}
            >
              {cat === "all" ? "All" : cat}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search beverages..."
            aria-label="Search beverages"
            className="w-full pl-9 pr-4 py-2 rounded-full bg-card border border-gold/20 text-cream placeholder:text-muted-foreground text-sm focus:outline-none focus:border-gold/60 transition-colors"
          />
        </div>
      </div>

      {/* Loading State */}
      {filteredQuery.isLoading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6" aria-label="Loading menu">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="bg-card rounded-2xl overflow-hidden shadow-lg animate-pulse">
              <div className="h-48 bg-secondary" />
              <div className="p-5 space-y-3">
                <div className="h-5 bg-secondary rounded w-2/3" />
                <div className="h-3 bg-secondary rounded w-full" />
                <div className="h-5 bg-secondary rounded w-1/4" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error State with Retry */}
      {filteredQuery.isError && (
        <div className="bg-card rounded-2xl p-10 text-center gold-border max-w-lg mx-auto">
          <p className="text-cream text-lg font-serif mb-2">Unable to load our menu</p>
          <p className="text-muted-foreground text-sm mb-6">
            {filteredQuery.error?.message || "Please check your connection and try again."}
          </p>
          <button
            onClick={() => {
              void filteredQuery.refetch();
              void fullMenuQuery.refetch();
            }}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-gradient-to-r from-gold to-gold-light text-primary-foreground font-semibold hover:scale-105 transition-transform"
          >
            <RefreshCw size={16} /> Retry
          </button>
        </div>
      )}

      {/* Empty State */}
      {!filteredQuery.isLoading && !filteredQuery.isError && products.length === 0 && (
        <div className="bg-card rounded-2xl p-10 text-center gold-border max-w-lg mx-auto">
          <p className="text-cream text-lg font-serif mb-2">No beverages found</p>
          <p className="text-muted-foreground text-sm">
            {search || category !== "all"
              ? "Try clearing your search or choosing a different category."
              : "Our menu is currently being updated. Please check back soon!"}
          </p>
        </div>
      )}

      {/* Product Grid */}
      {!filteredQuery.isLoading && !filteredQuery.isError && products.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {products.map((item) => (
            <MenuCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </section>
  );
};

export default MenuSection;
