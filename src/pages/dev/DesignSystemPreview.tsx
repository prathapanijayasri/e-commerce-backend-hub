import { PageHeading, LoadingState, EmptyState, ErrorState } from "@/components/design-system/FeedbackStates";
import StatusBadge from "@/components/admin/StatusBadge";

const SWATCHES = [
  { name: "Espresso", cls: "bg-espresso text-warm-cream", token: "--espresso" },
  { name: "Coffee Brown", cls: "bg-coffee-brown text-warm-cream", token: "--coffee-brown" },
  { name: "Caramel", cls: "bg-caramel text-primary-foreground", token: "--caramel" },
  { name: "Warm Cream", cls: "bg-warm-cream text-espresso", token: "--warm-cream" },
  { name: "Soft Beige", cls: "bg-soft-beige text-espresso", token: "--soft-beige" },
  { name: "Sage", cls: "bg-sage text-warm-cream", token: "--sage" },
  { name: "Success", cls: "bg-success text-success-foreground", token: "--success" },
  { name: "Warning", cls: "bg-warning text-warning-foreground", token: "--warning" },
  { name: "Info", cls: "bg-info text-info-foreground", token: "--info" },
  { name: "Destructive", cls: "bg-destructive text-destructive-foreground", token: "--destructive" },
];

const DesignSystemPreview = () => (
  <main className="min-h-screen bg-background text-foreground px-6 py-10">
    <div className="max-w-5xl mx-auto space-y-10">
      <PageHeading
        title="Sip & Soothe Design System"
        description="Development-only token, typography, and feedback component preview (excluded from production builds)."
      />

      <section className="space-y-4">
        <h2 className="font-serif text-2xl text-primary">Semantic Color Palette</h2>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {SWATCHES.map((s) => (
            <div key={s.token} className={`rounded-xl p-4 border border-border ${s.cls}`}>
              <p className="font-medium text-sm">{s.name}</p>
              <p className="text-xs opacity-80 font-mono">{s.token}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-serif text-2xl text-primary">Typography & Numeric Scale</h2>
        <div className="surface-card p-6 space-y-3">
          <p className="font-serif text-4xl">Display Heading — Playfair Display</p>
          <p className="font-serif text-2xl text-muted-foreground">Section Heading — Warm Editorial</p>
          <p className="text-base">Body copy in Inter with generous readability and WCAG AA contrast.</p>
          <p className="text-sm text-muted-foreground">Supporting text and helper copy.</p>
          <p className="text-xl font-semibold text-primary numeric-tabular">₹1,250.00 · 50 units</p>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-serif text-2xl text-primary">Status Badges</h2>
        <div className="surface-card p-6 flex flex-wrap gap-2">
          <StatusBadge status="placed" />
          <StatusBadge status="preparing" />
          <StatusBadge status="completed" />
          <StatusBadge status="demo_unpaid" />
          <StatusBadge status="test_paid" />
          <StatusBadge status="captured" />
          <StatusBadge status="authorized" />
          <StatusBadge status="reconciliation_required" />
          <StatusBadge status="partially_refunded" />
          <StatusBadge status="refunded" />
          <StatusBadge status="cancelled" />
          <StatusBadge status="legacy_unverified" />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-serif text-2xl text-primary">Feedback States</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <LoadingState label="Brewing preview state…" />
          <EmptyState title="No items yet" description="Synthetic preview of an empty list or cart state." />
          <ErrorState title="Connection error" description="Synthetic preview of a recoverable error state." onRetry={() => {}} />
        </div>
      </section>
    </div>
  </main>
);

export default DesignSystemPreview;
