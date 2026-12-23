import { useMemo, useState } from "react";
import { RotateCcw, Search } from "lucide-react";
import { useProducts } from "@/hooks/useProducts";
import { EmptyState, ErrorState } from "@/components/design-system/FeedbackStates";
import MenuCard from "./MenuCard";
import VoiceOrder from "./VoiceOrder";

const CATEGORIES = ["all", "Hot Coffee", "Cold Beverages", "Tea & Specialty"];

type SortOption = "name_asc" | "price_asc" | "price_desc";

const MenuSection = () => {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState<SortOption>("name_asc");

  // Full active menu for VoiceOrder (cached independently by React Query)
  const fullMenuQuery = useProducts({ limit: 50, sort: "name_asc" });

  // Filtered menu for storefront display
  const filteredQuery = useProducts({
    search: search.trim() || undefined,
    category: category === "all" ? undefined : category,
    limit: 50,
    sort: "name_asc",
  });

  const allProducts = fullMenuQuery.data?.items ?? filteredQuery.data?.items ?? [];

  const products = useMemo(() => {
    const list = [...(filteredQuery.data?.items ?? [])];
    if (sort === "price_asc") {
      list.sort((a, b) => (a.priceInMinorUnits ?? a.price * 100) - (b.priceInMinorUnits ?? b.price * 100));
    } else if (sort === "price_desc") {
      list.sort((a, b) => (b.priceInMinorUnits ?? b.price * 100) - (a.priceInMinorUnits ?? a.price * 100));
    } else {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [filteredQuery.data?.items, sort]);

  const hasFilters = Boolean(search.trim()) || category !== "all" || sort !== "name_asc";

  const clearFilters = () => {
    setSearch("");
    setCategory("all");
    setSort("name_asc");
  };

  return (
    <section id="menu" aria-labelledby="menu-heading" className="py-20 px-4 max-w-7xl mx-auto">
      <div className="text-center max-w-2xl mx-auto space-y-3 mb-10">
        <p className="text-xs uppercase tracking-[0.2em] text-primary font-medium">
          Curated Catalog
        </p>
        <h2 id="menu-heading" className="font-serif text-4xl md:text-5xl font-semibold text-warm-cream">
          Our Menu
        </h2>
        <p className="text-muted-foreground text-base">
          Explore our handcrafted hot coffees, cold beverages, and specialty teas.
        </p>
      </div>

      {/* Voice Ordering */}
      <div className="max-w-md mx-auto mb-10">
        <VoiceOrder products={allProducts} />
      </div>

      {/* Category Pills, Search & Sort */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              aria-pressed={category === cat}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                category === cat
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-card text-warm-cream border border-border hover:border-primary/50"
              }`}
            >
              {cat === "all" ? "All" : cat}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search
              size={16}
              aria-hidden="true"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search beverages..."
              aria-label="Search beverages"
              className="w-full pl-9 pr-4 py-2 rounded-full bg-card border border-border text-warm-cream placeholder:text-muted-foreground text-sm focus:border-primary/60 transition-colors"
            />
          </div>

          <select
            aria-label="Sort beverages"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortOption)}
            className="px-4 py-2 rounded-full bg-card border border-border text-warm-cream text-sm focus:border-primary/60 transition-colors"
          >
            <option value="name_asc">Name: A–Z</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {/* Result Count & Reset */}
      {!filteredQuery.isLoading && !filteredQuery.isError && (
        <div className="flex items-center justify-between text-xs text-muted-foreground mb-6">
          <p className="numeric-tabular">
            Showing {products.length} {products.length === 1 ? "beverage" : "beverages"}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 text-primary hover:underline font-medium"
            >
              <RotateCcw size={12} aria-hidden="true" />
              Clear filters
            </button>
          )}
        </div>
      )}

      {/* Loading State */}
      {filteredQuery.isLoading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6" aria-label="Loading menu">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="surface-card overflow-hidden animate-pulse">
              <div className="aspect-[4/3] bg-secondary" />
              <div className="p-5 space-y-3">
                <div className="h-3 bg-secondary rounded w-1/3" />
                <div className="h-5 bg-secondary rounded w-2/3" />
                <div className="h-3 bg-secondary rounded w-full" />
                <div className="h-8 bg-secondary rounded-full w-full" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error State with Retry */}
      {filteredQuery.isError && (
        <div className="max-w-lg mx-auto">
          <ErrorState
            title="Unable to load our menu"
            description={filteredQuery.error?.message || "Please check your connection and try again."}
            onRetry={() => {
              void filteredQuery.refetch();
              void fullMenuQuery.refetch();
            }}
          />
        </div>
      )}

      {/* Empty State */}
      {!filteredQuery.isLoading && !filteredQuery.isError && products.length === 0 && (
        <div className="max-w-lg mx-auto">
          <EmptyState
            title="No beverages found"
            description={
              search || category !== "all"
                ? "Try clearing your search or choosing a different category."
                : "Our menu is currently being updated. Please check back soon!"
            }
            action={
              hasFilters ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="px-5 py-2 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90"
                >
                  Clear filters
                </button>
              ) : undefined
            }
          />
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
