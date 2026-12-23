import { useEffect, useState } from "react";
import { Coffee, LogOut, Menu, Package, ShoppingCart, Sparkles, User, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useCart } from "@/context/CartContext";
import { disconnectRealtimeSocket } from "@/realtime/socketClient";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";

const Navbar = () => {
  const { itemCount, resetCartOnLogout } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const isLoggedIn = Boolean(localStorage.getItem("token"));

  const navLinks = [
    { label: "Home", href: "#home" },
    { label: "Menu", href: "#menu" },
    { label: "AI Barista", href: "#ai-barista" },
    { label: "About", href: "#about" },
  ];

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const scrollTo = (id: string) => {
    setMobileOpen(false);
    if (location.pathname !== "/") {
      navigate("/");
      window.setTimeout(() => {
        document.querySelector(id)?.scrollIntoView({ behavior: "smooth" });
      }, 60);
      return;
    }
    document.querySelector(id)?.scrollIntoView({ behavior: "smooth" });
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("sip_and_soothe_user_id");
    disconnectRealtimeSocket();
    resetCartOnLogout();
    void queryClient.cancelQueries({ queryKey: ["recommendations"] });
    void queryClient.cancelQueries({ queryKey: ["preferences"] });
    void queryClient.cancelQueries({ queryKey: ["admin"] });
    void queryClient.cancelQueries({ queryKey: ["order-tracking"] });
    void queryClient.cancelQueries({ queryKey: ["payments"] });
    queryClient.removeQueries({ queryKey: ["recommendations"] });
    queryClient.removeQueries({ queryKey: ["preferences"] });
    queryClient.removeQueries({ queryKey: ["admin"] });
    queryClient.removeQueries({ queryKey: ["order-tracking"] });
    queryClient.removeQueries({ queryKey: ["payments"] });
    toast.success("Logged out successfully");
    navigate("/auth");
    setMobileOpen(false);
  };

  return (
    <header className="fixed top-0 w-full z-50 glass-dark border-b border-border/80">
      <nav aria-label="Primary navigation" className="max-w-7xl mx-auto flex items-center justify-between px-4 md:px-8 py-3">
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            scrollTo("#home");
          }}
          className="flex items-center gap-3 group shrink-0"
        >
          <span className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-sm transition-transform group-hover:scale-105">
            <Coffee size={20} aria-hidden="true" />
          </span>
          <span className="flex flex-col">
            <span className="font-serif text-lg md:text-xl font-semibold text-warm-cream leading-none">
              Sip &amp; Soothe
            </span>
            <span className="text-[10px] text-primary tracking-[0.2em] uppercase mt-1">
              Specialty Coffee
            </span>
          </span>
        </a>

        <ul className="hidden md:flex items-center gap-1">
          {navLinks.map((link) => (
            <li key={link.label}>
              <a
                href={link.href}
                onClick={(e) => {
                  e.preventDefault();
                  scrollTo(link.href);
                }}
                className="px-3.5 py-2 rounded-full text-sm font-medium text-warm-cream/90 hover:text-primary hover:bg-primary/10 transition-colors"
              >
                {link.label}
              </a>
            </li>
          ))}

          {isLoggedIn && (
            <>
              <li>
                <Link
                  to="/my-orders"
                  aria-current={location.pathname === "/my-orders" ? "page" : undefined}
                  className={`px-3.5 py-2 rounded-full text-sm font-medium transition-colors inline-flex items-center gap-1.5 ${
                    location.pathname === "/my-orders"
                      ? "bg-primary/15 text-primary"
                      : "text-warm-cream/90 hover:text-primary hover:bg-primary/10"
                  }`}
                >
                  <Package size={15} aria-hidden="true" />
                  My Orders
                </Link>
              </li>
              <li>
                <Link
                  to="/preferences"
                  aria-current={location.pathname === "/preferences" ? "page" : undefined}
                  className={`px-3.5 py-2 rounded-full text-sm font-medium transition-colors inline-flex items-center gap-1.5 ${
                    location.pathname === "/preferences"
                      ? "bg-primary/15 text-primary"
                      : "text-warm-cream/90 hover:text-primary hover:bg-primary/10"
                  }`}
                >
                  <Sparkles size={15} aria-hidden="true" />
                  Preferences
                </Link>
              </li>
            </>
          )}
        </ul>

        <div className="flex items-center gap-2.5">
          {isLoggedIn ? (
            <button
              type="button"
              onClick={handleLogout}
              className="hidden md:inline-flex items-center gap-1.5 border border-primary/60 text-primary px-4 py-2 rounded-full text-sm font-medium hover:bg-primary hover:text-primary-foreground transition-colors"
            >
              <LogOut size={15} aria-hidden="true" />
              Logout
            </button>
          ) : (
            <Link
              to="/auth"
              className="hidden md:inline-flex items-center gap-1.5 border border-primary/60 text-primary px-4 py-2 rounded-full text-sm font-medium hover:bg-primary hover:text-primary-foreground transition-colors"
            >
              <User size={15} aria-hidden="true" />
              Login
            </Link>
          )}

          <button
            type="button"
            onClick={() => scrollTo("#cart")}
            aria-label={`View shopping cart (${itemCount} ${itemCount === 1 ? "item" : "items"})`}
            className="relative w-11 h-11 rounded-full border border-primary/50 bg-primary/15 flex items-center justify-center text-warm-cream hover:bg-primary hover:text-primary-foreground transition-colors"
          >
            <ShoppingCart size={18} aria-hidden="true" />
            {itemCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 bg-destructive text-destructive-foreground rounded-full text-[11px] font-semibold numeric-tabular flex items-center justify-center">
                {itemCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            className="md:hidden w-11 h-11 rounded-full border border-border flex items-center justify-center text-warm-cream hover:bg-secondary transition-colors"
          >
            {mobileOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
        </div>
      </nav>

      {mobileOpen && (
        <div className="md:hidden glass-dark border-t border-border/80 px-4 py-5 space-y-1.5">
          {navLinks.map((link) => (
            <a
              key={link.label}
              href={link.href}
              onClick={(e) => {
                e.preventDefault();
                scrollTo(link.href);
              }}
              className="block px-4 py-3 rounded-xl text-warm-cream hover:bg-primary/10 transition-colors text-base font-medium"
            >
              {link.label}
            </a>
          ))}

          {isLoggedIn && (
            <>
              <Link
                to="/my-orders"
                className="flex items-center gap-2 px-4 py-3 rounded-xl text-warm-cream hover:bg-primary/10 transition-colors text-base font-medium"
                onClick={() => setMobileOpen(false)}
              >
                <Package size={16} aria-hidden="true" /> My Orders
              </Link>
              <Link
                to="/preferences"
                className="flex items-center gap-2 px-4 py-3 rounded-xl text-warm-cream hover:bg-primary/10 transition-colors text-base font-medium"
                onClick={() => setMobileOpen(false)}
              >
                <Sparkles size={16} aria-hidden="true" /> Preferences
              </Link>
            </>
          )}

          <div className="pt-3 border-t border-border/60">
            {isLoggedIn ? (
              <button
                type="button"
                onClick={handleLogout}
                className="w-full px-4 py-3 rounded-full text-primary border border-primary/60 text-sm font-medium flex items-center justify-center gap-2"
              >
                <LogOut size={16} aria-hidden="true" /> Logout
              </button>
            ) : (
              <Link
                to="/auth"
                className="block w-full px-4 py-3 rounded-full text-primary border border-primary/60 text-center text-sm font-medium"
                onClick={() => setMobileOpen(false)}
              >
                Login / Sign Up
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

export default Navbar;
