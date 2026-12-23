import { Suspense, useEffect, useRef, useState } from "react";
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
  { to: "/admin/ai-analyst", label: "AI Analyst", icon: Bot },
  { to: "/admin/audit-logs", label: "Audit Logs", icon: ShieldCheck },
  { to: "/admin/settings", label: "Settings", icon: Settings },
];

const AdminPageSkeleton = () => (
  <div className="space-y-5" role="status" aria-live="polite" aria-label="Loading page">
    <div className="h-8 w-48 bg-card rounded-xl motion-safe:animate-pulse" />
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="h-24 bg-card border border-border rounded-2xl motion-safe:animate-pulse" />
      ))}
    </div>
    <div className="h-64 bg-card border border-border rounded-2xl motion-safe:animate-pulse" />
  </div>
);

const AdminShell = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const { data } = useAdminMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();

  const currentLabel =
    NAV_ITEMS.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
    )?.label || "Admin";

  useEffect(() => {
    if (!sidebarOpen) return;
    closeButtonRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSidebarOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sidebarOpen]);

  const closeSidebar = () => {
    setSidebarOpen(false);
    menuButtonRef.current?.focus();
  };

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
    <div className="min-h-screen w-full overflow-x-hidden bg-background text-foreground flex">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-espresso/75 backdrop-blur-[2px] z-30 lg:hidden"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}

      {/* Espresso-themed Sidebar */}
      <aside
        id="admin-sidebar"
        aria-label="Administrator sidebar"
        className={`fixed lg:sticky lg:top-0 lg:h-screen inset-y-0 left-0 z-40 w-64 shrink-0 bg-espresso border-r border-border flex flex-col transition-transform duration-200 motion-reduce:transition-none ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="p-5 border-b border-border flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-serif text-lg text-primary font-semibold tracking-tight truncate">
              Sip &amp; Soothe
            </p>
            <p className="text-[11px] text-muted-foreground uppercase tracking-wider">
              Admin Workspace
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={closeSidebar}
            className="lg:hidden p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Close navigation"
          >
            <X size={18} aria-hidden="true" />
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
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  isActive
                    ? "bg-primary/15 text-primary border border-primary/35"
                    : "text-muted-foreground border border-transparent hover:text-foreground hover:bg-secondary/60"
                }`
              }
            >
              <Icon size={17} aria-hidden="true" />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-border space-y-2">
          <div className="px-3.5 py-2 rounded-xl bg-secondary/40 border border-border/60">
            <p className="text-xs font-medium text-foreground truncate">
              {data?.administrator.name || "Administrator"}
            </p>
            <p className="text-[11px] text-muted-foreground truncate">
              {data?.administrator.email || data?.businessTimezone || "Asia/Kolkata"}
            </p>
          </div>
          <Link
            to="/"
            className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs text-muted-foreground hover:text-foreground hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft size={14} aria-hidden="true" /> Back to Storefront
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs text-destructive hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LogOut size={14} aria-hidden="true" /> Log out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <header className="h-16 px-4 sm:px-6 border-b border-border bg-card/90 backdrop-blur flex items-center justify-between gap-4 sticky top-0 z-20 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Open navigation"
              aria-expanded={sidebarOpen}
              aria-controls="admin-sidebar"
            >
              <Menu size={20} aria-hidden="true" />
            </button>
            <nav aria-label="Breadcrumb" className="text-sm truncate">
              <span className="text-muted-foreground">Admin</span>
              <span className="mx-2 text-muted-foreground/60" aria-hidden="true">/</span>
              <span className="text-primary font-medium" aria-current="page">
                {currentLabel}
              </span>
            </nav>
          </div>

          <div className="text-right shrink-0">
            <p className="text-xs font-medium text-foreground">
              {data?.administrator.name || "Administrator"}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {data?.businessTimezone || "Asia/Kolkata"}
            </p>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto min-w-0 focus:outline-none">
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
