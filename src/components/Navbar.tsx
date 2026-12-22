import { useState } from "react";
import { ShoppingCart, Menu, X, User, LogOut } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useCart } from "@/context/CartContext";
import { disconnectRealtimeSocket } from "@/realtime/socketClient";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";

const Navbar = () => {
  const { itemCount, resetCartOnLogout } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isLoggedIn = !!localStorage.getItem("token");

  const navLinks = [
    { label: "Home", href: "#home", icon: "🏠" },
    { label: "Menu", href: "#menu", icon: "☕" },
    { label: "About", href: "#about", icon: "ℹ️" },
    { label: "Contact", href: "#contact", icon: "📧" },
  ];

  const scrollTo = (id: string) => {
    const el = document.querySelector(id);
    el?.scrollIntoView({ behavior: "smooth" });
    setMobileOpen(false);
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
    <nav className="fixed top-0 w-full z-50 glass-dark gold-border border-b transition-all duration-300">
      <div className="max-w-7xl mx-auto flex items-center justify-between px-4 md:px-8 py-3">
        {/* Logo */}
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            scrollTo("#home");
          }}
          className="flex items-center gap-3 group"
        >
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-gold to-gold-light flex items-center justify-center text-2xl relative overflow-hidden">
            <span className="relative z-10">☕</span>
          </div>

          <div className="flex flex-col">
            <span className="font-serif text-xl font-bold text-cream leading-none">
              Sip & Soothe
            </span>
            <span className="text-xs text-gold tracking-widest font-light">
              COMFORT IN EVERY CUP
            </span>
          </div>
        </a>

        {/* Desktop Nav */}
        <ul className="hidden md:flex items-center gap-1">
          {navLinks.map((link) => (
            <li key={link.label}>
              <a
                href={link.href}
                onClick={(e) => {
                  e.preventDefault();
                  scrollTo(link.href);
                }}
                className="px-4 py-2 rounded-full text-cream hover:bg-gold/15 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-gold/20 transition-all duration-300 flex items-center gap-2 text-sm font-medium"
              >
                <span>{link.icon}</span>
                {link.label}
              </a>
            </li>
          ))}

          {/* My Orders & Preferences — only when logged in */}
          {isLoggedIn && (
            <>
              <li>
                <Link
                  to="/my-orders"
                  className="px-4 py-2 rounded-full text-cream hover:bg-gold/15 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-gold/20 transition-all duration-300 flex items-center gap-2 text-sm font-medium"
                >
                  📦 My Orders
                </Link>
              </li>
              <li>
                <Link
                  to="/preferences"
                  className="px-4 py-2 rounded-full text-cream hover:bg-gold/15 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-gold/20 transition-all duration-300 flex items-center gap-2 text-sm font-medium"
                >
                  ✨ Preferences
                </Link>
              </li>
            </>
          )}
        </ul>

        {/* Actions */}
        <div className="flex items-center gap-3">
          {isLoggedIn ? (
            <button
              onClick={handleLogout}
              className="hidden md:flex items-center gap-2 border border-gold text-gold px-4 py-2 rounded-full text-sm font-medium hover:bg-gold hover:text-primary-foreground transition-all duration-300"
            >
              <LogOut size={16} />
              Logout
            </button>
          ) : (
            <Link
              to="/auth"
              className="hidden md:flex items-center gap-2 border border-gold text-gold px-4 py-2 rounded-full text-sm font-medium hover:bg-gold hover:text-primary-foreground transition-all duration-300"
            >
              <User size={16} />
              Login
            </Link>
          )}

          <button
            onClick={() => scrollTo("#cart")}
            className="relative w-11 h-11 rounded-full border-2 border-gold bg-gold/20 flex items-center justify-center text-cream hover:bg-gold hover:text-primary-foreground transition-all duration-300"
          >
            <ShoppingCart size={18} />
            {itemCount > 0 && (
              <span className="absolute -top-2 -right-2 w-5 h-5 bg-destructive text-destructive-foreground rounded-full text-xs font-bold flex items-center justify-center">
                {itemCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="md:hidden text-cream p-2"
          >
            {mobileOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="md:hidden glass-dark border-t gold-border p-6 space-y-2">
          {navLinks.map((link) => (
            <a
              key={link.label}
              href={link.href}
              onClick={(e) => {
                e.preventDefault();
                scrollTo(link.href);
              }}
              className="block px-4 py-3 rounded-xl text-cream hover:bg-gold/15 transition-colors text-lg"
            >
              <span className="mr-3">{link.icon}</span>
              {link.label}
            </a>
          ))}

          {isLoggedIn && (
            <Link
              to="/my-orders"
              className="block px-4 py-3 rounded-xl text-cream hover:bg-gold/15 transition-colors text-lg"
              onClick={() => setMobileOpen(false)}
            >
              📦 My Orders
            </Link>
          )}

          {isLoggedIn ? (
            <button
              onClick={handleLogout}
              className="w-full px-4 py-3 rounded-xl text-gold border border-gold text-center mt-4 flex items-center justify-center gap-2"
            >
              <LogOut size={16} /> Logout
            </button>
          ) : (
            <Link
              to="/auth"
              className="block px-4 py-3 rounded-xl text-gold border border-gold text-center mt-4"
              onClick={() => setMobileOpen(false)}
            >
              Login / Sign Up
            </Link>
          )}
        </div>
      )}
    </nav>
  );
};

export default Navbar;