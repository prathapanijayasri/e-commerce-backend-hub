import { useState } from "react";
import { useAdminAuditLogs } from "@/hooks/useAdmin";
import AdminEmptyState from "@/components/admin/AdminEmptyState";
import { PageHeading, LoadingState, ErrorState } from "@/components/design-system/FeedbackStates";

const AuditLogs = () => {
  const [search, setSearch] = useState("");
  const [entityType, setEntityType] = useState("all");
  const query = useAdminAuditLogs({ search, entityType, limit: 40 });
  const items = query.data?.items || [];

  return (
    <div className="space-y-6">
      <PageHeading
        title="Audit Logs"
        description="Append-only administrative activity history. Secrets, passwords, tokens, and private customer profiles are never logged."
      />

      <div className="flex flex-wrap gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search action, entity ID, or reason…"
          aria-label="Search audit logs"
          className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-card border border-border text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <select
          aria-label="Filter by entity type"
          value={entityType}
          onChange={(e) => setEntityType(e.target.value)}
          className="px-3 py-2 rounded-xl bg-card border border-border text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="all">All entities</option>
          <option value="product">Product</option>
          <option value="inventory">Inventory</option>
          <option value="order">Order</option>
          <option value="security">Security</option>
        </select>
      </div>

      {query.isLoading ? (
        <LoadingState label="Loading audit logs…" />
      ) : query.isError ? (
        <ErrorState
          title="Unable to load audit logs"
          description={(query.error as Error)?.message || "Please retry."}
          onRetry={() => void query.refetch()}
        />
      ) : items.length === 0 ? (
        <AdminEmptyState title="No audit logs yet" description="Administrative mutations will appear here automatically." />
      ) : (
        <div className="surface-card overflow-x-auto">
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
                  <td className="p-3.5 text-foreground">{log.administrator?.name || "System"}</td>
                  <td className="p-3.5 font-mono text-primary">{log.action}</td>
                  <td className="p-3.5 text-foreground">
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
