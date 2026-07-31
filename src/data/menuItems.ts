import espressoImg from "@/assets/espresso.jpg";
import cappuccinoImg from "@/assets/cappuccino.jpg";
import latteImg from "@/assets/latte.jpg";
import mochaImg from "@/assets/mocha.jpg";
import coldBrewImg from "@/assets/cold-brew.jpg";
import matchaImg from "@/assets/matcha.jpg";

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  image: string;
}

export const menuItems: MenuItem[] = [
  {
    id: "espresso",
    name: "Espresso",
    description: "A rich, concentrated shot of pure coffee pleasure.",
    price: 250,
    image: espressoImg,
  },
  {
    id: "cappuccino",
    name: "Cappuccino",
    description: "Perfectly frothed milk, rich espresso, and a velvety finish.",
    price: 350,
    image: cappuccinoImg,
  },
  {
    id: "latte",
    name: "Latte",
    description: "Smooth espresso with steamed milk and a thin layer of foam.",
    price: 350,
    image: latteImg,
  },
  {
    id: "mocha",
    name: "Mocha",
    description: "A decadent blend of chocolate, espresso, and steamed milk.",
    price: 400,
    image: mochaImg,
  },
  {
    id: "americano",
    name: "Americano",
    description: "Espresso shots topped with hot water for a bold, smooth cup.",
    price: 300,
    image: espressoImg,
  },
  {
    id: "macchiato",
    name: "Macchiato",
    description: 'Espresso "stained" with a dollop of milk foam.',
    price: 325,
    image: cappuccinoImg,
  },
  {
    id: "cortado",
    name: "Cortado",
    description: "Espresso cut with an equal amount of warm milk to reduce acidity.",
    price: 325,
    image: latteImg,
  },
  {
    id: "flat-white",
    name: "Flat White",
    description: "Espresso with microfoam, known for its strong, smooth taste.",
    price: 375,
    image: cappuccinoImg,
  },
  {
    id: "drip-coffee",
    name: "Drip Coffee",
    description: "Freshly brewed, a classic cup for a perfect start.",
    price: 200,
    image: espressoImg,
  },
  {
    id: "cold-brew",
    name: "Cold Brew",
    description: "Smooth, low-acidity coffee brewed over 12 hours for max flavor.",
    price: 425,
    image: coldBrewImg,
  },
  {
    id: "iced-matcha",
    name: "Iced Matcha Latte",
    description: "Premium ceremonial-grade matcha blended with chilled milk.",
    price: 450,
    image: matchaImg,
  },
  {
    id: "chai-latte",
    name: "Chai Latte",
    description: "Warm, spiced tea latte with cinnamon, cardamom, and ginger.",
    price: 350,
    image: latteImg,
  },
];
