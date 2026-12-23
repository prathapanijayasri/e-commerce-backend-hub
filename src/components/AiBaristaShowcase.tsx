import { MessageSquare, Mic, ShoppingBag, Sparkles } from "lucide-react";

const CAPABILITIES = [
  {
    icon: Sparkles,
    title: "Personalized picks",
    description: "Tailor drink suggestions using your optional taste preferences and budget.",
  },
  {
    icon: MessageSquare,
    title: "Menu questions",
    description: "Ask about prices, categories, or availability straight from the live catalog.",
  },
  {
    icon: ShoppingBag,
    title: "Cart assistance",
    description: "Review, add, or update items with explicit confirmation before any change.",
  },
  {
    icon: Mic,
    title: "Voice ordering",
    description: "Speak your order hands-free with safe review and confirmation first.",
  },
];

const AiBaristaShowcase = () => {
  const openAssistant = () => {
    const trigger = document.querySelector<HTMLButtonElement>('button[aria-label="Open coffee assistant"]');
    if (trigger) {
      trigger.click();
    } else {
      document.querySelector("#menu")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <section id="ai-barista" aria-labelledby="ai-barista-heading" className="py-20 px-4">
      <div className="max-w-7xl mx-auto surface-card p-8 md:p-12 bg-gradient-to-br from-espresso via-card to-coffee-brown/30 border-primary/25">
        <div className="grid lg:grid-cols-2 gap-10 items-center">
          <div className="space-y-5">
            <p className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-primary font-medium">
              <Sparkles size={14} aria-hidden="true" />
              Intelligent Coffee Companion
            </p>
            <h2
              id="ai-barista-heading"
              className="font-serif text-3xl sm:text-4xl md:text-5xl font-semibold text-warm-cream leading-tight"
            >
              Meet your personal AI Barista.
            </h2>
            <p className="text-muted-foreground text-base leading-relaxed max-w-xl">
              Explore coffee recommendations, discover drinks that suit your preferences, and get help building your order — always with your explicit confirmation.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={openAssistant}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity"
              >
                <MessageSquare size={16} aria-hidden="true" />
                Open AI Barista
              </button>
              <a
                href="#menu"
                onClick={(e) => {
                  e.preventDefault();
                  document.querySelector("#menu")?.scrollIntoView({ behavior: "smooth" });
                }}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full border border-border text-warm-cream font-medium text-sm hover:bg-secondary transition-colors"
              >
                Try Voice Ordering
              </a>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {CAPABILITIES.map(({ icon: Icon, title, description }) => (
              <div key={title} className="rounded-xl bg-espresso/60 border border-border/80 p-5 space-y-2">
                <span className="w-9 h-9 rounded-lg bg-primary/15 text-primary flex items-center justify-center">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <h3 className="font-serif text-lg text-warm-cream">{title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export default AiBaristaShowcase;
