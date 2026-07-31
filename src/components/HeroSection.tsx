import heroImage from "@/assets/hero-coffee.jpg";

const HeroSection = () => {
  return (
    <section
      id="home"
      className="relative min-h-screen flex flex-col items-center justify-center text-center px-4 overflow-hidden"
    >
      {/* Background Image */}
      <div
        className="absolute inset-0 bg-cover bg-center bg-fixed"
        style={{ backgroundImage: `url(${heroImage})` }}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-background/80 via-background/60 to-background" />

      {/* Floating beans */}
      <div className="absolute inset-0 pointer-events-none">
        {["☕", "🫘", "☕", "🫘"].map((bean, i) => (
          <span
            key={i}
            className="absolute text-2xl text-gold opacity-30 animate-float"
            style={{
              left: `${10 + i * 25}%`,
              top: `${20 + i * 15}%`,
              animationDelay: `${i}s`,
            }}
          >
            {bean}
          </span>
        ))}
      </div>

      {/* Content */}
      <div className="relative z-10 max-w-3xl animate-fade-in-up">
        <h1 className="font-serif text-5xl md:text-7xl font-bold text-gradient-gold mb-6 leading-tight">
          Welcome to Sip & Soothe
        </h1>
        <p className="text-lg md:text-xl text-cream/90 mb-10 max-w-xl mx-auto">
          Discover Your Perfect Moment of Comfort with Every Carefully Crafted Cup
        </p>
        <a
          href="#menu"
          onClick={(e) => {
            e.preventDefault();
            document.querySelector("#menu")?.scrollIntoView({ behavior: "smooth" });
          }}
          className="inline-block px-8 py-4 rounded-full bg-gradient-to-r from-gold to-gold-light text-primary-foreground font-semibold text-lg gold-glow hover:-translate-y-1 hover:shadow-xl transition-all duration-300"
        >
          Explore Our Menu
        </a>
      </div>
    </section>
  );
};

export default HeroSection;
