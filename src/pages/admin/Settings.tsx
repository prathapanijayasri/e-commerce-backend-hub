import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut, ShieldCheck } from "lucide-react";
import { useAdminMe } from "@/hooks/useAdmin";
import { PageHeading } from "@/components/design-system/FeedbackStates";

const Settings = () => {
  const { data } = useAdminMe();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const handleLogout = () => {
    void qc.cancelQueries({ queryKey: ["admin"] });
    qc.removeQueries({ queryKey: ["admin"] });
    void qc.cancelQueries({ queryKey: ["recommendations"] });
    qc.removeQueries({ queryKey: ["recommendations"] });
    void qc.cancelQueries({ queryKey: ["preferences"] });
    qc.removeQueries({ queryKey: ["preferences"] });
    void qc.cancelQueries({ queryKey: ["payments"] });
    qc.removeQueries({ queryKey: ["payments"] });
    localStorage.removeItem("token");
    localStorage.removeItem("sip_and_soothe_user_id");
    navigate("/auth");
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <PageHeading
        title="Settings"
        description="Read-only administrator session and system configuration summary. Server secrets and environment variables are never exposed."
      />

      <section className="surface-card p-6 space-y-4">
        <h2 className="font-serif text-lg text-foreground">Administrator Account</h2>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Name</dt>
            <dd className="text-foreground font-medium">{data?.administrator.name || "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Email</dt>
            <dd className="text-foreground font-medium">{data?.administrator.email || "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Role</dt>
            <dd className="text-primary font-medium uppercase">{data?.administrator.role || "admin"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Business Timezone</dt>
            <dd className="text-foreground font-medium">{data?.businessTimezone || "Asia/Kolkata"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Portal Version</dt>
            <dd className="text-foreground font-medium numeric-tabular">{data?.version || "1.0.0"}</dd>
          </div>
        </dl>

        <div className="pt-4 border-t border-border">
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-destructive/15 text-destructive border border-destructive/30 text-sm font-medium hover:bg-destructive/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LogOut size={15} aria-hidden="true" /> Log out of Admin Portal
          </button>
        </div>
      </section>

      <section className="surface-card p-6 space-y-3" aria-labelledby="system-config-heading">
        <h2 id="system-config-heading" className="font-serif text-lg text-foreground flex items-center gap-2">
          <ShieldCheck size={18} className="text-primary" aria-hidden="true" />
          Approved Deployment Scope (Static Policy)
        </h2>
        <p className="text-xs text-muted-foreground">
          Policy summary only — runtime environment flags are managed outside this portal and are not queried here.
        </p>
        <dl className="space-y-2.5 text-sm">
          <div className="flex items-center justify-between gap-4 border-b border-border/50 pb-2">
            <dt className="text-muted-foreground">Production Razorpay Payments</dt>
            <dd className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-secondary border border-border text-soft-beige">
              Current approved deployment scope: Razorpay disabled
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 border-b border-border/50 pb-2">
            <dt className="text-muted-foreground">AI Business Analyst Mode</dt>
            <dd className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-primary/15 border border-primary/30 text-primary">
              Strictly Read-Only (12 Tools)
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">Customer AI Barista</dt>
            <dd className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-secondary border border-border text-foreground">
              Separate Context (11 Tools)
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
};

export default Settings;
