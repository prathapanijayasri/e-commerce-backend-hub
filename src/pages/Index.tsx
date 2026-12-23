import Navbar from "@/components/Navbar";
import HeroSection from "@/components/HeroSection";
import RecommendationsSection from "@/components/RecommendationsSection";
import MenuSection from "@/components/MenuSection";
import AiBaristaShowcase from "@/components/AiBaristaShowcase";
import CartSection from "@/components/CartSection";
import AboutSection from "@/components/AboutSection";
import ContactSection from "@/components/ContactSection";
import Footer from "@/components/Footer";

const Index = () => {
  return (
    <div className="min-h-screen bg-gradient-coffee">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <HeroSection />
        <RecommendationsSection />
        <MenuSection />
        <AiBaristaShowcase />
        <CartSection />
        <AboutSection />
        <ContactSection />
      </main>
      <Footer />
    </div>
  );
};

export default Index;
