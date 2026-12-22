import { useState } from "react";
import { useAdminAuditLogs } from "@/hooks/useAdmin";
import AdminEmptyState from "@/components/admin/AdminEmptyState";

const AuditLogs = () => {
  const [search, setSearch] = useState("");
  const [entityType, setEntityType] = useState("all");
  const query = useAdminAuditLogs({ search, entityType, limit: 40 });
  const items = query.data?.items || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl text-gold">Audit Logs</h1>
        <p className="text-xs text-muted-foreground mt-1">
          Append-only administrative activity history. Secrets, passwords, tokens, and private customer profiles are never logged.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search action, entity ID, or reason…"
          aria-label="Search audit logs"
          className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-card border border-gold/20 text-sm text-cream"
        />
        <select
          aria-label="Filter by entity type"
          value={entityType}
          onChange={(e) => setEntityType(e.target.value)}
          className="px-3 py-2 rounded-xl bg-card border border-gold/20 text-sm text-cream"
        >
          <option value="all">All entities</option>
          <option value="product">Product</option>
          <option value="inventory">Inventory</option>
          <option value="order">Order</option>
        </select>
      </div>

      {items.length === 0 ? (
        <AdminEmptyState title="No audit logs yet" description="Administrative mutations will appear here automatically." />
      ) : (
        <div className="bg-card border border-gold/15 rounded-2xl overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="p-3.5">Time</th>
                <th className="p-3.5">Admin</th>
                <th className="p-3.5">Action</th>
                <th className="p-3.5">Entity</th>
                <th className="p-3.5">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {items.map((log) => (
                <tr key={log._id}>
                  <td className="p-3.5 text-muted-foreground whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="p-3.5 text-cream">{log.administrator?.name || "System"}</td>
                  <td className="p-3.5 font-mono text-gold">{log.action}</td>
                  <td className="p-3.5 text-cream">
                    <span className="capitalize text-muted-foreground">{log.entityType}:</span> {log.entityId}
                  </td>
                  <td className="p-3.5 text-muted-foreground">{log.reason || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default AuditLogs;
