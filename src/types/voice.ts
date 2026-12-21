import { Product } from "@/types/product";

export type VoiceStatus =
  | "idle"
  | "requesting_permission"
  | "listening"
  | "processing"
  | "awaiting_confirmation"
  | "speaking"
  | "success"
  | "error"
  | "unsupported";

export type VoiceLocale = "en-IN" | "en-US" | "en-GB";

export interface VoiceLocaleOption {
  code: VoiceLocale;
  label: string;
}

export const VOICE_LOCALE_OPTIONS: VoiceLocaleOption[] = [
  { code: "en-IN", label: "English (India)" },
  { code: "en-US", label: "English (US)" },
  { code: "en-GB", label: "English (UK)" },
];

export interface VoiceAction {
  type:
    | "VIEW_CART"
    | "REVIEW_CHECKOUT"
    | "VIEW_ORDERS"
    | "LOGIN_REQUIRED"
    | "ADD_TO_CART"
    | "CONFIRM_ACTION";
  productCode?: string;
  confirmationId?: string;
  label?: string;
}

export interface VoicePriceChange {
  productCode: string;
  productName: string;
  previousPrice: number;
  currentPrice: number;
}

export interface VoicePendingConfirmation {
  confirmationId: string;
  proposalId?: string | null;
  toolName: "addToCart" | "updateCart" | "removeFromCart" | string;
  summary: string;
  productName?: string;
  quantity?: number;
  unitPrice?: number;
  unitPriceMinor?: number | null;
  subtotal?: number;
  available?: boolean;
  stockCount?: number;
  /** True when created locally for a guest or offline fallback (never touches private backend cart) */
  isLocalGuest?: boolean;
  localProduct?: Product;
}

export interface VoiceMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  products?: Product[];
  actions?: VoiceAction[];
  isError?: boolean;
  isFallback?: boolean;
  /** True for private responses (e.g., orders/cart) that must not be read aloud automatically */
  isPrivate?: boolean;
  retryText?: string;
  timestamp: number;
}
