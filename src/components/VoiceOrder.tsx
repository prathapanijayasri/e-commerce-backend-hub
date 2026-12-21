import { Product } from "@/types/product";
import VoiceAssistant from "./voice/VoiceAssistant";

interface VoiceOrderProps {
  products?: Product[];
}

const VoiceOrder = ({ products = [] }: VoiceOrderProps) => {
  return <VoiceAssistant products={products} />;
};

export default VoiceOrder;
