import Navbar from "@/components/Navbar";
import HeroSection from "@/components/HeroSection";
import RecommendationsSection from "@/components/RecommendationsSection";
import MenuSection from "@/components/MenuSection";
import CartSection from "@/components/CartSection";
import AboutSection from "@/components/AboutSection";
import ContactSection from "@/components/ContactSection";
import Footer from "@/components/Footer";

const Index = () => {
  return (
    <div className="min-h-screen bg-gradient-coffee">
      <Navbar />
      <HeroSection />
      <RecommendationsSection />
      <MenuSection />
      <CartSection />
      <AboutSection />
      <ContactSection />
      <Footer />
    </div>
  );
};

export default Index;
