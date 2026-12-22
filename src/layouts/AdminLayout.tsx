import { Suspense, useState } from "react";
import { NavLink, Link, Outlet, useNavigate, useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  LayoutDashboard,
  Coffee,
  ShoppingBag,
  Boxes,
  Users,
  BarChart3,
  Bot,
  CreditCard,
  ShieldCheck,
  Settings,
  LogOut,
  Menu,
  X,
  ArrowLeft,
} from "lucide-react";
import { useAdminMe } from "@/hooks/useAdmin";
import AdminRouteGuard from "@/components/admin/AdminRouteGuard";
import AdminErrorBoundary from "@/components/admin/AdminErrorBoundary";

const NAV_ITEMS = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/admin/products", label: "Products", icon: Coffee },
  { to: "/admin/orders", label: "Orders", icon: ShoppingBag },
  { to: "/admin/payments", label: "Payments", icon: CreditCard },
  { to: "/admin/inventory", label: "Inventory", icon: Boxes },
  { to: "/admin/customers", label: "Customers", icon: Users },
  { to: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/admin/ai-analyst", label: "AI Business Analyst", icon: Bot },
  { to: "/admin/audit-logs", label: "Audit Logs", icon: ShieldCheck },
  { to: "/admin/settings", label: "Settings", icon: Settings },
];

const AdminPageSkeleton = () => (
  <div className="space-y-5" aria-label="Loading page">
    <div className="h-8 w-48 bg-card rounded-xl motion-safe:animate-pulse" />
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="h-24 bg-card rounded-2xl motion-safe:animate-pulse" />
      ))}
    </div>
    <div className="h-64 bg-card rounded-2xl motion-safe:animate-pulse" />
  </div>
);

const AdminShell = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { data } = useAdminMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();

  const currentLabel =
    NAV_ITEMS.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
    )?.label || "Admin";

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
    <div className="min-h-screen w-full overflow-x-hidden bg-background text-cream flex">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky lg:top-0 lg:h-screen inset-y-0 left-0 z-40 w-64 shrink-0 bg-card border-r border-gold/15 flex flex-col transition-transform duration-200 motion-reduce:transition-none ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="p-5 border-b border-gold/15 flex items-center justify-between">
          <div>
            <p className="font-serif text-lg text-gold font-semibold">Sip &amp; Soothe</p>
            <p className="text-[11px] text-muted-foreground uppercase tracking-wider">Admin Portal</p>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-muted-foreground hover:text-cream"
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Admin navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors motion-reduce:transition-none ${
                  isActive
                    ? "bg-gold/15 text-gold border border-gold/30"
                    : "text-muted-foreground hover:text-cream hover:bg-secondary/60"
                }`
              }
            >
              <Icon size={17} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-gold/15 space-y-1">
          <Link
            to="/"
            className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs text-muted-foreground hover:text-cream hover:bg-secondary/60"
          >
            <ArrowLeft size={14} /> Back to Storefront
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs text-destructive hover:bg-destructive/10"
          >
            <LogOut size={14} /> Log out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <header className="h-16 px-4 sm:px-6 border-b border-gold/15 bg-card/90 backdrop-blur flex items-center justify-between gap-4 sticky top-0 z-20 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-cream hover:bg-secondary"
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>
            <div className="text-sm truncate">
              <span className="text-muted-foreground">Admin</span>
              <span className="mx-2 text-muted-foreground/50">/</span>
              <span className="text-gold font-medium">{currentLabel}</span>
            </div>
          </div>

          <div className="text-right shrink-0">
            <p className="text-xs font-medium text-cream">{data?.administrator.name || "Administrator"}</p>
            <p className="text-[11px] text-muted-foreground">{data?.businessTimezone || "Asia/Kolkata"}</p>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto min-w-0">
          {/* Inner ErrorBoundary + Suspense prevents lazy child routes from unmounting AdminLayout */}
          <AdminErrorBoundary resetKey={location.pathname}>
            <Suspense fallback={<AdminPageSkeleton />}>
              <Outlet />
            </Suspense>
          </AdminErrorBoundary>
        </main>
      </div>
    </div>
  );
};

const AdminLayout = () => (
  <AdminErrorBoundary title="Admin Portal Error">
    <AdminRouteGuard>
      <AdminShell />
    </AdminRouteGuard>
  </AdminErrorBoundary>
);

export default AdminLayout;
