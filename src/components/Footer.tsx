import { Coffee } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";

const Footer = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isLoggedIn = Boolean(localStorage.getItem("token"));

  const scrollTo = (id: string) => {
    if (location.pathname !== "/") {
      navigate("/");
      window.setTimeout(() => {
        document.querySelector(id)?.scrollIntoView({ behavior: "smooth" });
      }, 60);
      return;
    }
    document.querySelector(id)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <footer className="bg-espresso border-t border-border/80 pt-14 pb-8 px-4">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 pb-10 border-b border-border/60">
          <div className="space-y-3 lg:col-span-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                <Coffee size={18} aria-hidden="true" />
              </span>
              <span className="font-serif text-xl font-semibold text-warm-cream">
                Sip &amp; Soothe
              </span>
            </div>
            <p className="text-sm text-muted-foreground max-w-sm leading-relaxed">
              A warm specialty coffee commerce platform pairing curated beverages with privacy-first AI assistance.
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              Explore
            </h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <a href="#home" onClick={(e) => { e.preventDefault(); scrollTo("#home"); }} className="hover:text-warm-cream transition-colors">
                  Home
                </a>
              </li>
              <li>
                <a href="#menu" onClick={(e) => { e.preventDefault(); scrollTo("#menu"); }} className="hover:text-warm-cream transition-colors">
                  Menu
                </a>
              </li>
              <li>
                <a href="#ai-barista" onClick={(e) => { e.preventDefault(); scrollTo("#ai-barista"); }} className="hover:text-warm-cream transition-colors">
                  AI Barista
                </a>
              </li>
              <li>
                <a href="#about" onClick={(e) => { e.preventDefault(); scrollTo("#about"); }} className="hover:text-warm-cream transition-colors">
                  About
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              Account
            </h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {isLoggedIn ? (
                <>
                  <li>
                    <Link to="/my-orders" className="hover:text-warm-cream transition-colors">
                      My Orders
                    </Link>
                  </li>
                  <li>
                    <Link to="/preferences" className="hover:text-warm-cream transition-colors">
                      Preferences &amp; Privacy
                    </Link>
                  </li>
                  <li>
                    <Link to="/checkout" className="hover:text-warm-cream transition-colors">
                      Checkout
                    </Link>
                  </li>
                </>
              ) : (
                <li>
                  <Link to="/auth" className="hover:text-warm-cream transition-colors">
                    Login / Sign Up
                  </Link>
                </li>
              )}
              <li>
                <a href="#contact" onClick={(e) => { e.preventDefault(); scrollTo("#contact"); }} className="hover:text-warm-cream transition-colors">
                  Contact
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
          <p>© 2026 Sip &amp; Soothe. Comfort in every cup.</p>
          <p>Portfolio demonstration platform — no real-money payments enabled.</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
