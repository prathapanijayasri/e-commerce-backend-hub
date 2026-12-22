import { useState } from "react";
import { toast } from "sonner";
import { useAdminInventory, useAdminMovements, useAdminAdjustStock } from "@/hooks/useAdmin";
import StatusBadge from "@/components/admin/StatusBadge";

const Inventory = () => {
  const inventoryQuery = useAdminInventory();
  const movementsQuery = useAdminMovements();
  const adjustMutation = useAdminAdjustStock();

  const [selectedCode, setSelectedCode] = useState("");
  const [pool, setPool] = useState<"merchant" | "demo">("demo");
  const [mode, setMode] = useState<"increase" | "decrease" | "set">("increase");
  const [quantity, setQuantity] = useState("10");
  const [reason, setReason] = useState("");

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCode || !reason.trim()) {
      toast.error("Select a product and provide a reason.");
      return;
    }
    const qty = Number.parseInt(quantity, 10);
    if (!Number.isInteger(qty) || qty < 0) {
      toast.error("Quantity must be a non-negative integer.");
      return;
    }
    try {
      await adjustMutation.mutateAsync({
        productCode: selectedCode,
        inventoryPool: pool,
        mode,
        quantity: qty,
        reason: reason.trim(),
        idempotencyKey: `ui-adj-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      });
      toast.success("Inventory adjusted and logged.");
      setReason("");
    } catch (err) {
      toast.error((err as Error).message || "Adjustment failed.");
    }
  };

  const items = inventoryQuery.data?.items || [];
  const movements = movementsQuery.data?.items || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl text-gold">Inventory</h1>
        <p className="text-xs text-muted-foreground mt-1">
          Merchant stock and demo stock are strictly isolated. Every adjustment writes a movement and audit record.
        </p>
      </div>

      {/* Adjustment Form */}
      <form onSubmit={(e) => void handleAdjust(e)} className="bg-card border border-gold/20 rounded-2xl p-5 space-y-4">
        <h2 className="font-serif text-lg text-cream">Adjust Stock</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-sm">
          <select
            aria-label="Select product"
            value={selectedCode}
            onChange={(e) => setSelectedCode(e.target.value)}
            className="px-3 py-2 rounded-xl bg-secondary border border-border text-cream"
          >
            <option value="">Choose product…</option>
            {items.map((item) => (
              <option key={item.productCode} value={item.productCode}>
                {item.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Inventory pool"
            value={pool}
            onChange={(e) => setPool(e.target.value as "merchant" | "demo")}
            className="px-3 py-2 rounded-xl bg-secondary border border-border text-cream"
          >
            <option value="demo">Demo Stock</option>
            <option value="merchant">Merchant Stock</option>
          </select>
          <select
            aria-label="Adjustment mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as "increase" | "decrease" | "set")}
            className="px-3 py-2 rounded-xl bg-secondary border border-border text-cream"
          >
            <option value="increase">Increase (+)</option>
            <option value="decrease">Decrease (-)</option>
            <option value="set">Set Exact</option>
          </select>
          <input
            type="number"
            min="0"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            aria-label="Adjustment quantity"
            className="px-3 py-2 rounded-xl bg-secondary border border-border text-cream"
          />
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (required)"
            aria-label="Adjustment reason"
            className="px-3 py-2 rounded-xl bg-secondary border border-border text-cream"
          />
        </div>
        <button
          type="submit"
          disabled={adjustMutation.isPending}
          className="px-4 py-2 rounded-xl bg-gold text-primary-foreground text-xs font-semibold"
        >
          Apply Adjustment
        </button>
      </form>

      {/* Current Stock Table */}
      <div className="bg-card border border-gold/15 rounded-2xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="p-4">Product</th>
              <th className="p-4">Code</th>
              <th className="p-4">Merchant Stock</th>
              <th className="p-4">Demo Stock</th>
              <th className="p-4">Threshold</th>
              <th className="p-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {items.map((item) => (
              <tr key={item.productCode}>
                <td className="p-4 font-medium text-cream">{item.name}</td>
                <td className="p-4 font-mono text-xs text-gold">{item.productCode}</td>
                <td className="p-4 text-cream">{item.merchantStock}</td>
                <td className={`p-4 font-semibold ${item.demoStock === 0 ? "text-destructive" : item.demoStock <= item.lowStockThreshold ? "text-amber-300" : "text-emerald-400"}`}>
                  {item.demoStock}
                </td>
                <td className="p-4 text-xs text-muted-foreground">{item.lowStockThreshold}</td>
                <td className="p-4"><StatusBadge status={item.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Recent Movements */}
      <div className="bg-card border border-gold/15 rounded-2xl p-5 space-y-3">
        <h2 className="font-serif text-lg text-cream">Recent Inventory Movements</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="py-2 pr-3">Product</th>
                <th className="py-2 pr-3">Pool</th>
                <th className="py-2 pr-3">Change</th>
                <th className="py-2 pr-3">Before → After</th>
                <th className="py-2 pr-3">Reason</th>
                <th className="py-2">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {movements.map((m) => (
                <tr key={m._id}>
                  <td className="py-2 pr-3 font-mono text-gold">{m.productCode}</td>
                  <td className="py-2 pr-3 capitalize">{m.inventoryPool}</td>
                  <td className={`py-2 pr-3 font-semibold ${m.quantityChange >= 0 ? "text-emerald-400" : "text-destructive"}`}>
                    {m.quantityChange >= 0 ? `+${m.quantityChange}` : m.quantityChange}
                  </td>
                  <td className="py-2 pr-3">{m.previousStock} → {m.newStock}</td>
                  <td className="py-2 pr-3 text-muted-foreground">{m.note || m.reason}</td>
                  <td className="py-2 text-muted-foreground">{new Date(m.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Inventory;
