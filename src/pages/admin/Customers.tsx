import { useState } from "react";
import { useAdminCustomers } from "@/hooks/useAdmin";
import AdminEmptyState from "@/components/admin/AdminEmptyState";
import { PageHeading, LoadingState, ErrorState } from "@/components/design-system/FeedbackStates";

const Customers = () => {
  const [search, setSearch] = useState("");
  const query = useAdminCustomers({ search, limit: 30 });
  const items = query.data?.items || [];

  return (
    <div className="space-y-6">
      <PageHeading
        title="Customers"
        description="Privacy-conscious directory. Passwords, tokens, AI chats, voice transcripts, and preferences are never exposed."
      />

      <input
        type="text"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search by customer name or email…"
        aria-label="Search customers"
        className="w-full max-w-md px-3.5 py-2 rounded-xl bg-card border border-border text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />

      {query.isLoading ? (
        <LoadingState label="Loading customers…" />
      ) : query.isError ? (
        <ErrorState
          title="Unable to load customers"
          description={(query.error as Error)?.message || "Please retry."}
          onRetry={() => void query.refetch()}
        />
      ) : items.length === 0 ? (
        <AdminEmptyState title="No customers found" description="No registered customers match your search." />
      ) : (
        <div className="surface-card overflow-x-auto">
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
                  <td className="p-4 font-medium text-foreground">{c.name}</td>
                  <td className="p-4 text-xs text-muted-foreground">{c.email}</td>
                  <td className="p-4 text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(c.registeredAt).toLocaleDateString()}
                  </td>
                  <td className="p-4 text-foreground numeric-tabular">{c.orderCount}</td>
                  <td className="p-4 text-warning numeric-tabular">{c.demoOrderCount}</td>
                  <td className="p-4 text-success numeric-tabular">{c.verifiedPaidOrderCount}</td>
                  <td className="p-4 text-right font-medium text-foreground numeric-tabular whitespace-nowrap">
                    ₹{c.verifiedSpending.toFixed(0)}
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

export default Customers;
