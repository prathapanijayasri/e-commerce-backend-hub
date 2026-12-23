import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Coffee, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { API_BASE_URL } from "@/config";
import { useCart } from "@/context/CartContext";
import heroImage from "@/assets/hero-coffee.jpg";

const Auth = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { syncCartAfterLogin } = useCart();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setErrorMsg(null);
    setLoading(true);

    try {
      const url = isLogin
        ? `${API_BASE_URL}/api/auth/login`
        : `${API_BASE_URL}/api/auth/register`;

      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          isLogin
            ? { email, password }
            : { name: username, email, password }
        ),
      });

      const data = (await response.json()) as {
        message?: string;
        token?: string;
        user?: { id?: string };
      };

      if (!response.ok) {
        throw new Error(data.message || "Authentication failed. Please try again.");
      }

      if (isLogin && data.token) {
        localStorage.setItem("token", data.token);
        if (data.user?.id) {
          localStorage.setItem("sip_and_soothe_user_id", String(data.user.id));
        }
        // Sync cart in background so login navigation never waits on extra RTTs
        void syncCartAfterLogin();
        toast.success("Login successful");
        navigate("/");
      } else {
        toast.success("Registration successful. Please sign in.");
        setIsLogin(true);
        setPassword("");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Authentication failed";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-background flex items-center justify-center px-4 py-10 focus:outline-none">
      <div className="w-full max-w-4xl grid lg:grid-cols-2 surface-card overflow-hidden">
        {/* Desktop Editorial Brand Panel */}
        <div className="hidden lg:flex relative flex-col justify-between p-10 bg-espresso overflow-hidden">
          <img
            src={heroImage}
            alt="Specialty coffee brewed at Sip and Soothe"
            className="absolute inset-0 w-full h-full object-cover opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-espresso via-espresso/75 to-espresso/60" />

          <Link to="/" className="relative z-10 inline-flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
              <Coffee size={20} aria-hidden="true" />
            </span>
            <span className="font-serif text-xl font-semibold text-warm-cream">
              Sip &amp; Soothe
            </span>
          </Link>

          <div className="relative z-10 space-y-4">
            <h1 className="font-serif text-4xl font-semibold text-warm-cream leading-tight">
              Every sip. A little escape.
            </h1>
            <p className="text-sm text-soft-beige/90 leading-relaxed">
              Sign in to keep your cart synced, manage your taste preferences, and track your coffee orders in real time.
            </p>
            <div className="inline-flex items-center gap-2 text-xs text-primary">
              <ShieldCheck size={15} aria-hidden="true" />
              Secure JWT authentication &amp; privacy-first preferences
            </div>
          </div>
        </div>

        {/* Form Column */}
        <div className="p-6 sm:p-10 flex flex-col justify-center">
          <div className="lg:hidden text-center mb-6">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                <Coffee size={18} aria-hidden="true" />
              </span>
              <span className="font-serif text-2xl font-semibold text-warm-cream">
                Sip &amp; Soothe
              </span>
            </Link>
          </div>

          <div className="mb-6">
            <h2 className="font-serif text-3xl font-semibold text-foreground">
              {isLogin ? "Welcome back" : "Create your account"}
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {isLogin
                ? "Enter your email and password to continue."
                : "Join Sip & Soothe to save your favorites and track orders."}
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mb-4 rounded-xl bg-destructive/15 border border-destructive/40 px-4 py-3 text-sm text-destructive"
            >
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate={false}>
            {!isLogin && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Full name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  minLength={2}
                  className="w-full px-4 py-3 rounded-xl bg-secondary border border-border text-foreground placeholder:text-muted-foreground text-sm focus:border-primary/60 transition-colors"
                  placeholder="Your name"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-muted-foreground mb-1.5">
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-4 py-3 rounded-xl bg-secondary border border-border text-foreground placeholder:text-muted-foreground text-sm focus:border-primary/60 transition-colors"
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-muted-foreground mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={isLogin ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  className="w-full px-4 py-3 pr-11 rounded-xl bg-secondary border border-border text-foreground placeholder:text-muted-foreground text-sm focus:border-primary/60 transition-colors"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-full bg-primary text-primary-foreground font-semibold text-sm gold-glow hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {loading ? "Please wait…" : isLogin ? "Sign In" : "Create Account"}
            </button>
          </form>

          <p className="text-center text-sm text-muted-foreground mt-6">
            {isLogin ? "Don't have an account?" : "Already have an account?"}{" "}
            <button
              type="button"
              onClick={() => {
                setIsLogin((prev) => !prev);
                setErrorMsg(null);
              }}
              className="text-primary hover:underline font-medium"
            >
              {isLogin ? "Sign Up" : "Sign In"}
            </button>
          </p>

          <div className="text-center mt-5">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-warm-cream transition-colors"
            >
              <ArrowLeft size={14} aria-hidden="true" />
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
};

export default Auth;
