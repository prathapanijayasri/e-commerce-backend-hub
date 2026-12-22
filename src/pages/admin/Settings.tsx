import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { useAdminMe } from "@/hooks/useAdmin";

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
    localStorage.removeItem("token");
    localStorage.removeItem("sip_and_soothe_user_id");
    navigate("/auth");
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="font-serif text-3xl text-gold">Settings</h1>
        <p className="text-xs text-muted-foreground mt-1">
          Administrator session summary. Server secrets and environment variables are never exposed.
        </p>
      </div>

      <div className="bg-card border border-gold/15 rounded-2xl p-6 space-y-4">
        <h2 className="font-serif text-lg text-cream">Administrator Account</h2>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Name</dt>
            <dd className="text-cream font-medium">{data?.administrator.name || "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Email</dt>
            <dd className="text-cream font-medium">{data?.administrator.email || "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Role</dt>
            <dd className="text-gold font-medium uppercase">{data?.administrator.role || "admin"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Business Timezone</dt>
            <dd className="text-cream font-medium">{data?.businessTimezone || "Asia/Kolkata"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Portal Version</dt>
            <dd className="text-cream font-medium">{data?.version || "1.0.0"}</dd>
          </div>
        </dl>

        <div className="pt-4 border-t border-border">
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-destructive/15 text-destructive border border-destructive/30 text-sm font-medium hover:bg-destructive/25"
          >
            <LogOut size={15} /> Log out of Admin Portal
          </button>
        </div>
      </div>
    </div>
  );
};

export default Settings;
