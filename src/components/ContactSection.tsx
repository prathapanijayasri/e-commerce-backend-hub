import { Mail, MapPin, Phone } from "lucide-react";

const ContactSection = () => (
  <section id="contact" className="py-20 px-4 max-w-5xl mx-auto">
    <h2 className="font-serif text-4xl md:text-5xl text-center text-gold mb-4 relative">
      Get In Touch
      <span className="block w-24 h-0.5 bg-gradient-to-r from-transparent via-gold to-transparent mx-auto mt-3" />
    </h2>
    <div className="grid md:grid-cols-3 gap-6 mt-12">
      {[
        { icon: <MapPin size={24} />, title: "Visit Us", text: "123 Coffee Lane, Downtown" },
        { icon: <Phone size={24} />, title: "Call Us", text: "+91 98765 43210" },
        { icon: <Mail size={24} />, title: "Email Us", text: "hello@sipandsoothe.com" },
      ].map((item) => (
        <div
          key={item.title}
          className="bg-card rounded-2xl p-8 text-center hover:-translate-y-1 transition-all duration-300 shadow-lg group"
        >
          <div className="w-14 h-14 rounded-full bg-gold/20 flex items-center justify-center text-gold mx-auto mb-4 group-hover:bg-gold group-hover:text-primary-foreground transition-colors">
            {item.icon}
          </div>
          <h3 className="font-serif text-lg text-gold mb-2">{item.title}</h3>
          <p className="text-muted-foreground text-sm">{item.text}</p>
        </div>
      ))}
    </div>
  </section>
);

export default ContactSection;
