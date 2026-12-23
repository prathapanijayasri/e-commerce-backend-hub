import { Coffee, Compass, ShieldCheck } from "lucide-react";

const PILLARS = [
  {
    icon: Coffee,
    title: "Curated coffee catalog",
    description: "Twelve signature hot coffees, cold beverages, and specialty teas with transparent pricing.",
  },
  {
    icon: Compass,
    title: "Effortless discovery",
    description: "Browse by category, filter to match your taste, or ask the AI Barista for tailored suggestions.",
  },
  {
    icon: ShieldCheck,
    title: "Privacy-first ordering",
    description: "Every preference, cart update, and order action respects your explicit confirmation and consent.",
  },
];

const AboutSection = () => (
  <section id="about" aria-labelledby="about-heading" className="py-20 px-4 max-w-7xl mx-auto">
    <div className="text-center max-w-2xl mx-auto space-y-3 mb-12">
      <p className="text-xs uppercase tracking-[0.2em] text-primary font-medium">
        Our Story
      </p>
      <h2 id="about-heading" className="font-serif text-4xl md:text-5xl font-semibold text-warm-cream">
        Thoughtful coffee discovery.
      </h2>
      <p className="text-muted-foreground text-base leading-relaxed">
        At Sip &amp; Soothe, finding your next favorite cup should feel calm, welcoming, and tailored to you — combining specialty coffee commerce with helpful, confirmation-first AI assistance.
      </p>
    </div>

    <div className="grid md:grid-cols-3 gap-6">
      {PILLARS.map(({ icon: Icon, title, description }) => (
        <div key={title} className="surface-card p-6 space-y-3">
          <span className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center">
            <Icon size={20} aria-hidden="true" />
          </span>
          <h3 className="font-serif text-xl font-semibold text-warm-cream">{title}</h3>
          <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
        </div>
      ))}
    </div>
  </section>
);

export default AboutSection;
