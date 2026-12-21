import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, RotateCcw, Save } from "lucide-react";
import { API_BASE_URL } from "@/config";
import { useProducts } from "@/hooks/useProducts";
import { CustomerPreferences } from "@/hooks/useRecommendations";

const CATEGORY_OPTIONS = ["Hot Coffee", "Cold Beverages", "Tea & Specialty"];
const TEMP_OPTIONS = ["hot", "cold"];
const FLAVOR_OPTIONS = ["bold", "strong", "smooth", "creamy", "sweet", "chocolatey", "earthy", "spiced", "refreshing"];
const CAFFEINE_OPTIONS = ["any", "none", "low", "medium", "high"] as const;

const Preferences = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const productsQuery = useProducts({ limit: 50 });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [personalizationEnabled, setPersonalizationEnabled] = useState(true);
  const [orderHistoryConsent, setOrderHistoryConsent] = useState(false);
  const [behavioralConsent, setBehavioralConsent] = useState(false);
  const [preferredCategories, setPreferredCategories] = useState<string[]>([]);
  const [preferredTemperatures, setPreferredTemperatures] = useState<string[]>([]);
  const [preferredFlavors, setPreferredFlavors] = useState<string[]>([]);
  const [caffeinePreference, setCaffeinePreference] = useState<"none" | "low" | "medium" | "high" | "any">("any");
  const [minBudget, setMinBudget] = useState("");
  const [maxBudget, setMaxBudget] = useState("");
  const [favoriteProductCodes, setFavoriteProductCodes] = useState<string[]>([]);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Please log in to manage preferences");
      navigate("/auth");
      return;
    }

    const load = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/preferences`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          localStorage.removeItem("token");
          navigate("/auth");
          return;
        }
        const data = (await res.json()) as CustomerPreferences;
        setPersonalizationEnabled(Boolean(data.personalizationEnabled));
        setOrderHistoryConsent(Boolean(data.orderHistoryConsent));
        setBehavioralConsent(Boolean(data.behavioralConsent));
        setPreferredCategories(data.preferredCategories || []);
        setPreferredTemperatures(data.preferredTemperatures || []);
        setPreferredFlavors(data.preferredFlavors || []);
        setCaffeinePreference(data.caffeinePreference || "any");
        setMinBudget(data.minBudget !== null && data.minBudget !== undefined ? String(data.minBudget) : "");
        setMaxBudget(data.maxBudget !== null && data.maxBudget !== undefined ? String(data.maxBudget) : "");
        setFavoriteProductCodes(data.favoriteProductCodes || []);
      } catch {
        toast.error("Failed to load preferences");
      } finally {
        setLoading(false);
      }
    };

    void load();
  }, [navigate]);

  const toggleValue = (list: string[], value: string, setter: (next: string[]) => void) => {
    setter(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem("token");
    if (!token) return;

    const minVal = minBudget.trim() === "" ? null : Number(minBudget);
    const maxVal = maxBudget.trim() === "" ? null : Number(maxBudget);

    if (minVal !== null && (Number.isNaN(minVal) || minVal < 0)) {
      toast.error("Minimum budget must be a non-negative number.");
      return;
    }
    if (maxVal !== null && (Number.isNaN(maxVal) || maxVal < 0)) {
      toast.error("Maximum budget must be a non-negative number.");
      return;
    }
    if (minVal !== null && maxVal !== null && minVal > maxVal) {
      toast.error("Minimum budget cannot exceed maximum budget.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/preferences`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          personalizationEnabled,
          orderHistoryConsent,
          behavioralConsent,
          preferredCategories,
          preferredTemperatures,
          preferredFlavors,
          caffeinePreference,
          minBudget: minVal,
          maxBudget: maxVal,
          favoriteProductCodes,
        }),
      });
      const data = (await res.json()) as { message?: string };
      if (!res.ok) throw new Error(data.message || "Failed to save preferences");

      void queryClient.invalidateQueries({ queryKey: ["recommendations"] });
      toast.success("Preferences saved!");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save preferences");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    const token = localStorage.getItem("token");
    if (!token) return;
    setResetting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/preferences`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to reset preferences");

      setPersonalizationEnabled(true);
      setOrderHistoryConsent(false);
      setBehavioralConsent(false);
      setPreferredCategories([]);
      setPreferredTemperatures([]);
      setPreferredFlavors([]);
      setCaffeinePreference("any");
      setMinBudget("");
      setMaxBudget("");
      setFavoriteProductCodes([]);

      void queryClient.invalidateQueries({ queryKey: ["recommendations"] });
      toast.success("Preferences reset to defaults (account and orders preserved).");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to reset preferences");
    } finally {
      setResetting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-coffee flex items-center justify-center">
        <p className="text-cream text-lg">Loading preferences...</p>
      </div>
    );
  }

  const catalog = productsQuery.data?.items || [];

  return (
    <div className="min-h-screen bg-gradient-coffee px-4 py-10">
      <div className="max-w-3xl mx-auto">
        <Link to="/" className="text-muted-foreground hover:text-gold inline-flex items-center gap-2 mb-6">
          <ArrowLeft size={18} /> Back to Home
        </Link>

        <h1 className="font-serif text-4xl text-gold mb-2">Coffee Preferences</h1>
        <p className="text-muted-foreground text-sm mb-8">
          Control how Sip & Soothe personalizes recommendations. Resetting never deletes your account or order history.
        </p>

        <form onSubmit={handleSave} className="space-y-6 bg-card rounded-2xl p-6 md:p-8 shadow-2xl gold-border">
          {/* Privacy & Consent */}
          <div className="space-y-3 pb-5 border-b border-gold/20">
            <h2 className="font-serif text-xl text-gold">Personalization & Privacy</h2>
            <label className="flex items-center justify-between gap-4 text-cream text-sm">
              <span>Enable personalized recommendations</span>
              <input
                type="checkbox"
                checked={personalizationEnabled}
                onChange={(e) => setPersonalizationEnabled(e.target.checked)}
                className="accent-amber-500 w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between gap-4 text-cream text-sm">
              <span>Allow order-history analysis for suggestions (opt-in)</span>
              <input
                type="checkbox"
                checked={orderHistoryConsent}
                onChange={(e) => setOrderHistoryConsent(e.target.checked)}
                className="accent-amber-500 w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between gap-4 text-cream text-sm opacity-75">
              <span>Allow optional behavioral personalization (not yet active — no events collected)</span>
              <input
                type="checkbox"
                checked={behavioralConsent}
                disabled
                onChange={(e) => setBehavioralConsent(e.target.checked)}
                className="accent-amber-500 w-4 h-4"
              />
            </label>
          </div>

          {/* Categories */}
          <div>
            <p className="text-sm text-gold font-medium mb-2">Preferred Categories</p>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_OPTIONS.map((cat) => (
                <button
                  type="button"
                  key={cat}
                  onClick={() => toggleValue(preferredCategories, cat, setPreferredCategories)}
                  className={`px-3 py-1.5 rounded-full text-xs border transition-colors ${
                    preferredCategories.includes(cat)
                      ? "bg-gold text-primary-foreground border-gold"
                      : "bg-secondary text-cream border-gold/20"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Temperature & Caffeine */}
          <div className="grid sm:grid-cols-2 gap-6">
            <div>
              <p className="text-sm text-gold font-medium mb-2">Temperature</p>
              <div className="flex gap-2">
                {TEMP_OPTIONS.map((t) => (
                  <button
                    type="button"
                    key={t}
                    onClick={() => toggleValue(preferredTemperatures, t, setPreferredTemperatures)}
                    className={`px-4 py-1.5 rounded-full text-xs capitalize border transition-colors ${
                      preferredTemperatures.includes(t)
                        ? "bg-gold text-primary-foreground border-gold"
                        : "bg-secondary text-cream border-gold/20"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="caffeine" className="block text-sm text-gold font-medium mb-2">
                Caffeine Preference
              </label>
              <select
                id="caffeine"
                value={caffeinePreference}
                onChange={(e) => setCaffeinePreference(e.target.value as typeof caffeinePreference)}
                className="w-full px-3 py-2 rounded-xl bg-secondary border border-gold/20 text-cream text-sm"
              >
                {CAFFEINE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt.charAt(0).toUpperCase() + opt.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Flavors */}
          <div>
            <p className="text-sm text-gold font-medium mb-2">Preferred Flavors</p>
            <div className="flex flex-wrap gap-2">
              {FLAVOR_OPTIONS.map((flavor) => (
                <button
                  type="button"
                  key={flavor}
                  onClick={() => toggleValue(preferredFlavors, flavor, setPreferredFlavors)}
                  className={`px-3 py-1.5 rounded-full text-xs capitalize border transition-colors ${
                    preferredFlavors.includes(flavor)
                      ? "bg-gold text-primary-foreground border-gold"
                      : "bg-secondary text-cream border-gold/20"
                  }`}
                >
                  {flavor}
                </button>
              ))}
            </div>
          </div>

          {/* Budget Range */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="minBudget" className="block text-sm text-gold font-medium mb-1">
                Min Budget (₹)
              </label>
              <input
                id="minBudget"
                type="number"
                min={0}
                value={minBudget}
                onChange={(e) => setMinBudget(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-xl bg-secondary border border-gold/20 text-cream text-sm"
              />
            </div>
            <div>
              <label htmlFor="maxBudget" className="block text-sm text-gold font-medium mb-1">
                Max Budget (₹)
              </label>
              <input
                id="maxBudget"
                type="number"
                min={0}
                value={maxBudget}
                onChange={(e) => setMaxBudget(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-xl bg-secondary border border-gold/20 text-cream text-sm"
              />
            </div>
          </div>

          {/* Favorite Drinks */}
          {catalog.length > 0 && (
            <div>
              <p className="text-sm text-gold font-medium mb-2">Favorite Drinks</p>
              <div className="flex flex-wrap gap-2">
                {catalog.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => toggleValue(favoriteProductCodes, p.id, setFavoriteProductCodes)}
                    className={`px-3 py-1.5 rounded-full text-xs border transition-colors ${
                      favoriteProductCodes.includes(p.id)
                        ? "bg-gold text-primary-foreground border-gold"
                        : "bg-secondary text-cream border-gold/20"
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap gap-3 pt-4 border-t border-gold/20">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-full bg-gradient-to-r from-gold to-gold-light text-primary-foreground font-semibold text-sm flex items-center gap-2 disabled:opacity-50"
            >
              <Save size={15} /> {saving ? "Saving..." : "Save Preferences"}
            </button>
            <button
              type="button"
              onClick={() => void handleReset()}
              disabled={resetting}
              className="px-5 py-2.5 rounded-full border border-destructive/50 text-destructive text-sm font-medium flex items-center gap-2 hover:bg-destructive/10 disabled:opacity-50"
            >
              <RotateCcw size={15} /> {resetting ? "Resetting..." : "Reset Preferences"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default Preferences;
