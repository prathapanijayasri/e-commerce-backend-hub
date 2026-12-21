export interface Product {
  id: string;
  productCode?: string | null;
  name: string;
  description: string;
  category?: string;
  price: number;
  priceInMinorUnits?: number;
  currency?: "INR";
  image: string;
  stock?: number;
  demoStock?: number;
  lowStockThreshold?: number;
  isLowStock?: boolean;
  isAvailable?: boolean;
  inStock?: boolean;
  demoInStock?: boolean;
  status?: "active" | "archived";
  ingredients?: string[];
  allergens?: string;
  dietary?: string[];
  temperature?: "hot" | "cold" | "unknown";
  flavorProfile?: string[];
  caffeineLevel?: "none" | "low" | "medium" | "high" | "unknown";
}

export interface ProductPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ProductsResponse {
  items: Product[];
  pagination: ProductPagination;
}

export function isProductOrderable(product: Product): boolean {
  if (product.status === "archived") return false;
  if (product.isAvailable === false) return false;

  // Demo mode consistently checks demoStock so merchant stock remains isolated
  if (product.demoStock !== undefined) {
    return product.demoStock > 0;
  }

  if (product.stock !== undefined) {
    return product.stock > 0;
  }

  return true;
}
