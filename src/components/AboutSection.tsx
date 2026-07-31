const AboutSection = () => (
  <section id="about" className="py-20 px-4 max-w-5xl mx-auto">
    <h2 className="font-serif text-4xl md:text-5xl text-center text-gold mb-4 relative">
      About Us
      <span className="block w-24 h-0.5 bg-gradient-to-r from-transparent via-gold to-transparent mx-auto mt-3" />
    </h2>
    <div className="grid md:grid-cols-2 gap-10 mt-12 items-center">
      <div className="space-y-6 text-cream/90 leading-relaxed">
        <p>
          At <strong className="text-gold">Sip & Soothe</strong>, we believe that every cup of coffee is a moment of
          comfort. Our journey began with a simple idea — to bring people together through the art of coffee making.
        </p>
        <p>
          We source our beans from sustainable farms around the world, ensuring every sip tells a story of quality,
          passion, and care. From bold Robusta to delicate Arabica, we craft each drink with precision and love.
        </p>
        <div className="grid grid-cols-3 gap-4 pt-4">
          {[
            { num: "12+", label: "Varieties" },
            { num: "50K+", label: "Cups Served" },
            { num: "4.9★", label: "Rating" },
          ].map((stat) => (
            <div key={stat.label} className="text-center p-4 rounded-xl bg-secondary/50">
              <div className="text-2xl font-bold text-gold">{stat.num}</div>
              <div className="text-xs text-muted-foreground mt-1">{stat.label}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="relative">
        <div className="aspect-square rounded-2xl bg-gradient-to-br from-gold/20 to-secondary flex items-center justify-center text-8xl">
          ☕
        </div>
      </div>
    </div>
  </section>
);

export default AboutSection;
