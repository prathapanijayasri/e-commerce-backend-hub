import { useState } from "react";
import { useAdminCustomers } from "@/hooks/useAdmin";
import AdminEmptyState from "@/components/admin/AdminEmptyState";

const Customers = () => {
  const [search, setSearch] = useState("");
  const query = useAdminCustomers({ search, limit: 30 });
  const items = query.data?.items || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl text-gold">Customers</h1>
        <p className="text-xs text-muted-foreground mt-1">
          Privacy-conscious directory. Passwords, tokens, AI chats, voice transcripts, and preferences are never exposed.
        </p>
      </div>

      <input
        type="text"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search by customer name or email…"
        aria-label="Search customers"
        className="w-full max-w-md px-3 py-2 rounded-xl bg-card border border-gold/20 text-sm text-cream"
      />

      {items.length === 0 ? (
        <AdminEmptyState title="No customers found" description="No registered customers match your search." />
      ) : (
        <div className="bg-card border border-gold/15 rounded-2xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="p-4">Name</th>
                <th className="p-4">Email</th>
                <th className="p-4">Registered</th>
                <th className="p-4">Orders</th>
                <th className="p-4">Demo Orders</th>
                <th className="p-4">Paid Orders</th>
                <th className="p-4 text-right">Verified Spend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {items.map((c) => (
                <tr key={c.id}>
                  <td className="p-4 font-medium text-cream">{c.name}</td>
                  <td className="p-4 text-xs text-muted-foreground">{c.email}</td>
                  <td className="p-4 text-xs text-muted-foreground">{new Date(c.registeredAt).toLocaleDateString()}</td>
                  <td className="p-4 text-cream">{c.orderCount}</td>
                  <td className="p-4 text-amber-300">{c.demoOrderCount}</td>
                  <td className="p-4 text-emerald-400">{c.verifiedPaidOrderCount}</td>
                  <td className="p-4 text-right font-medium text-cream">₹{c.verifiedSpending.toFixed(0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default Customers;
