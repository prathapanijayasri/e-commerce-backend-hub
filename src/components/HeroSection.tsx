import { ArrowRight, Sparkles } from "lucide-react";
import heroImageJpg from "@/assets/hero-coffee.jpg";
import heroImage768 from "@/assets/hero-coffee-768.webp";
import heroImage1280 from "@/assets/hero-coffee-1280.webp";
import heroImage1920 from "@/assets/hero-coffee-1920.webp";

const HeroSection = () => {
  const scrollTo = (selector: string) => {
    document.querySelector(selector)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <section
      id="home"
      aria-label="Welcome to Sip and Soothe"
      className="relative min-h-[90vh] flex items-center justify-center px-4 pt-24 pb-16 overflow-hidden"
    >
      <picture>
        <source
          type="image/webp"
          srcSet={`${heroImage768} 768w, ${heroImage1280} 1280w, ${heroImage1920} 1920w`}
          sizes="100vw"
        />
        <img
          src={heroImageJpg}
          alt="Freshly brewed specialty coffee on a warm table"
          width={1920}
          height={1080}
          loading="eager"
          decoding="sync"
          fetchPriority="high"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
      </picture>
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-espresso/85 via-espresso/65 to-background"
      />

      <div className="relative z-10 max-w-3xl mx-auto text-center space-y-6">
        <p className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/15 border border-primary/35 text-primary text-xs font-medium tracking-[0.18em] uppercase">
          <Sparkles size={13} aria-hidden="true" />
          Crafted Coffee &amp; Intelligent Discovery
        </p>

        <h1 className="font-serif text-4xl sm:text-5xl md:text-7xl font-semibold text-warm-cream leading-[1.1] tracking-tight">
          Every sip.{" "}
          <span className="text-gradient-gold">A little escape.</span>
        </h1>

        <p className="text-base sm:text-lg md:text-xl text-soft-beige/90 max-w-xl mx-auto leading-relaxed">
          Discover your favorite coffee, explore new flavors, and find your perfect cup with Sip &amp; Soothe.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <a
            href="#menu"
            onClick={(e) => {
              e.preventDefault();
              scrollTo("#menu");
            }}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-primary text-primary-foreground font-semibold text-base gold-glow hover:opacity-95 transition-opacity"
          >
            Explore the Menu
            <ArrowRight size={17} aria-hidden="true" />
          </a>

          <a
            href="#ai-barista"
            onClick={(e) => {
              e.preventDefault();
              scrollTo("#ai-barista");
            }}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full border border-warm-cream/40 bg-espresso/50 text-warm-cream font-medium text-base hover:bg-warm-cream/10 transition-colors"
          >
            Meet Your AI Barista
          </a>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
