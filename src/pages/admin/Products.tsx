import { useState } from "react";
import { Plus, Archive, RotateCcw, Pencil, Search } from "lucide-react";
import { toast } from "sonner";
import {
  useAdminProducts,
  useAdminCreateProduct,
  useAdminUpdateProduct,
  useAdminArchiveProduct,
} from "@/hooks/useAdmin";
import StatusBadge from "@/components/admin/StatusBadge";
import AdminEmptyState from "@/components/admin/AdminEmptyState";
import { PageHeading, LoadingState, ErrorState } from "@/components/design-system/FeedbackStates";

interface ProductFormState {
  productCode: string;
  name: string;
  description: string;
  category: string;
  price: string;
  image: string;
  lowStockThreshold: string;
  temperature: "hot" | "cold" | "unknown";
  caffeineLevel: "none" | "low" | "medium" | "high" | "unknown";
  allergens: string;
  isAvailable: boolean;
}

const EMPTY_FORM: ProductFormState = {
  productCode: "",
  name: "",
  description: "",
  category: "Hot Coffee",
  price: "",
  image: "/images/espresso.jpg",
  lowStockThreshold: "5",
  temperature: "unknown",
  caffeineLevel: "unknown",
  allergens: "unknown",
  isAvailable: true,
};

const Products = () => {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);

  const productsQuery = useAdminProducts({ search, category, status, limit: 50 });
  const createMutation = useAdminCreateProduct();
  const updateMutation = useAdminUpdateProduct();
  const archiveMutation = useAdminArchiveProduct();

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEdit = (p: {
    productCode?: string;
    id: string;
    name: string;
    description: string;
    category?: string;
    price: number;
    image: string;
    lowStockThreshold?: number;
    temperature?: string;
    caffeineLevel?: string;
    allergens?: string;
    isAvailable?: boolean;
  }) => {
    setEditingId(p.productCode || p.id);
    setForm({
      productCode: p.productCode || p.id,
      name: p.name,
      description: p.description,
      category: p.category || "Hot Coffee",
      price: String(p.price),
      image: p.image,
      lowStockThreshold: String(p.lowStockThreshold ?? 5),
      temperature: (p.temperature as ProductFormState["temperature"]) || "unknown",
      caffeineLevel: (p.caffeineLevel as ProductFormState["caffeineLevel"]) || "unknown",
      allergens: p.allergens || "unknown",
      isAvailable: p.isAvailable ?? true,
    });
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(form.price);
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      toast.error("Please enter a valid non-negative price.");
      return;
    }

    const payload = {
      ...(editingId ? {} : { productCode: form.productCode.trim().toLowerCase() }),
      name: form.name.trim(),
      description: form.description.trim(),
      category: form.category.trim(),
      priceInMinorUnits: Math.round(numericPrice * 100),
      image: form.image.trim(),
      lowStockThreshold: Math.max(0, Number.parseInt(form.lowStockThreshold, 10) || 0),
      temperature: form.temperature,
      caffeineLevel: form.caffeineLevel,
      allergens: form.allergens.trim() || "unknown",
      isAvailable: form.isAvailable,
    };

    try {
      if (editingId) {
        await updateMutation.mutateAsync({ id: editingId, payload });
        toast.success("Product updated.");
      } else {
        await createMutation.mutateAsync(payload);
        toast.success("Product created.");
      }
      setShowForm(false);
    } catch (err) {
      toast.error((err as Error).message || "Failed to save product.");
    }
  };

  const handleArchiveToggle = async (id: string, shouldArchive: boolean) => {
    try {
      await archiveMutation.mutateAsync({
        id,
        archived: shouldArchive,
        reason: shouldArchive ? "Archived via admin portal" : "Restored via admin portal",
      });
      toast.success(shouldArchive ? "Product archived." : "Product restored.");
    } catch (err) {
      toast.error((err as Error).message || "Action failed.");
    }
  };

  const items = productsQuery.data?.items || [];

  return (
    <div className="space-y-6">
      <PageHeading
        title="Products"
        description="Canonical coffee catalog. Soft-archival preserves historical orders and carts."
        action={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Plus size={16} aria-hidden="true" /> Add Product
          </button>
        }
      />

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products…"
            aria-label="Search admin products"
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-card border border-border text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <select
          aria-label="Filter by category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-3 py-2 rounded-xl bg-card border border-border text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="all">All categories</option>
          <option value="Hot Coffee">Hot Coffee</option>
          <option value="Cold Beverages">Cold Beverages</option>
          <option value="Tea & Specialty">Tea &amp; Specialty</option>
        </select>
        <select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3 py-2 rounded-xl bg-card border border-border text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="all">Active &amp; Archived</option>
          <option value="active">Active only</option>
          <option value="archived">Archived only</option>
        </select>
      </div>

      {/* Inline Create/Edit Form */}
      {showForm && (
        <form onSubmit={(e) => void handleSubmit(e)} className="surface-card border-primary/40 p-5 space-y-4">
          <h2 className="font-serif text-xl text-foreground">{editingId ? `Edit ${editingId}` : "Add New Product"}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
            {!editingId && (
              <label className="space-y-1">
                <span className="text-xs text-muted-foreground">Product Code *</span>
                <input
                  required
                  value={form.productCode}
                  onChange={(e) => setForm({ ...form, productCode: e.target.value })}
                  placeholder="e.g. vanilla-latte"
                  className="w-full px-3 py-2 rounded-xl bg-secondary border border-border text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </label>
            )}
            <label className="space-y-1">
              <span className="text-xs text-muted-foreground">Name *</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-secondary border border-border text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-muted-foreground">Category *</span>
              <input
                required
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-secondary border border-border text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-muted-foreground">Price (INR) *</span>
              <input
                required
                type="number"
                step="0.01"
                min="0"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-secondary border border-border text-foreground numeric-tabular focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-muted-foreground">Image Path / URL *</span>
              <input
                required
                value={form.image}
                onChange={(e) => setForm({ ...form, image: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-secondary border border-border text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-muted-foreground">Allergens</span>
              <input
                value={form.allergens}
                onChange={(e) => setForm({ ...form, allergens: e.target.value })}
                placeholder="unknown"
                className="w-full px-3 py-2 rounded-xl bg-secondary border border-border text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs text-muted-foreground">Description *</span>
              <input
                required
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-secondary border border-border text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-muted-foreground">Low-stock Threshold</span>
              <input
                type="number"
                min="0"
                value={form.lowStockThreshold}
                onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-secondary border border-border text-foreground numeric-tabular focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-foreground">
            <input
              type="checkbox"
              checked={form.isAvailable}
              onChange={(e) => setForm({ ...form, isAvailable: e.target.checked })}
              className="accent-primary"
            />
            Available on storefront
          </label>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={createMutation.isPending || updateMutation.isPending}
              className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {editingId ? "Save Changes" : "Create Product"}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-xl bg-secondary border border-border text-foreground text-xs hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Table */}
      {productsQuery.isLoading ? (
        <LoadingState label="Loading products…" />
      ) : productsQuery.isError ? (
        <ErrorState
          title="Unable to load products"
          description={(productsQuery.error as Error)?.message || "Please retry."}
          onRetry={() => void productsQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <AdminEmptyState title="No products match filters" description="Try adjusting search or category filters." />
      ) : (
        <div className="surface-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="p-4">Product</th>
                <th className="p-4">Code</th>
                <th className="p-4">Category</th>
                <th className="p-4">Price</th>
                <th className="p-4">Demo Stock</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {items.map((p) => (
                <tr key={p.id}>
                  <td className="p-4 font-medium text-foreground">{p.name}</td>
                  <td className="p-4 font-mono text-xs text-primary">{p.productCode || p.id}</td>
                  <td className="p-4 text-xs text-muted-foreground">{p.category}</td>
                  <td className="p-4 text-foreground numeric-tabular whitespace-nowrap">₹{p.price}</td>
                  <td className="p-4 text-xs text-foreground numeric-tabular">{p.demoStock ?? 0}</td>
                  <td className="p-4"><StatusBadge status={p.status || "active"} /></td>
                  <td className="p-4 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-secondary border border-border text-xs text-foreground hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Pencil size={12} aria-hidden="true" /> Edit
                    </button>
                    {p.status === "archived" ? (
                      <button
                        type="button"
                        disabled={archiveMutation.isPending}
                        onClick={() => void handleArchiveToggle(p.productCode || p.id, false)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-success/15 border border-success/30 text-xs text-success disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <RotateCcw size={12} aria-hidden="true" /> Restore
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={archiveMutation.isPending}
                        onClick={() => void handleArchiveToggle(p.productCode || p.id, true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-destructive/15 border border-destructive/30 text-xs text-destructive disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Archive size={12} aria-hidden="true" /> Archive
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default Products;
