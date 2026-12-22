import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { Product } from "@/types/product";
import { API_BASE_URL } from "@/config";

const GUEST_CART_STORAGE_KEY = "sip_and_soothe_guest_cart";
const GUEST_MERGE_KEY_STORAGE = "sip_and_soothe_guest_merge_key";
const MAX_CART_QUANTITY = 20;

export interface CartItem extends Product {
  quantity: number;
  lineTotalInMinorUnits?: number;
  available?: boolean;
  availableStock?: number;
  issue?: string | null;
}

interface CartApiResponse {
  items: CartItem[];
  totalInMinorUnits: number;
  total: number;
  itemCount: number;
  inventoryNote?: string;
}

interface CartContextType {
  items: CartItem[];
  addItem: (item: Product, quantity?: number) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, qty: number) => void;
  clearCart: () => void;
  syncCartAfterLogin: () => Promise<void>;
  resetCartOnLogout: () => void;
  refreshCart: () => Promise<void>;
  total: number;
  totalInMinorUnits: number;
  itemCount: number;
  inventoryNote: string;
  isSyncing: boolean;
  syncError: string | null;
}

const DEFAULT_INVENTORY_NOTE =
  "Cart items do not reserve stock. Availability is rechecked at checkout.";

const CartContext = createContext<CartContextType | undefined>(undefined);

function safeReadGuestCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(GUEST_CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const validItems: CartItem[] = [];
    const seen = new Set<string>();

    for (const entry of parsed) {
      if (typeof entry !== "object" || entry === null) continue;
      const candidate = entry as Record<string, unknown>;
      const id = typeof candidate.id === "string" ? candidate.id.trim() : "";
      const name = typeof candidate.name === "string" ? candidate.name.trim() : "";
      const price = typeof candidate.price === "number" && Number.isFinite(candidate.price) && candidate.price >= 0 ? candidate.price : -1;
      const quantity = typeof candidate.quantity === "number" && Number.isInteger(candidate.quantity) ? candidate.quantity : 0;
      const image = typeof candidate.image === "string" ? candidate.image : "";
      const description = typeof candidate.description === "string" ? candidate.description : "";

      if (!id || !name || price < 0 || quantity < 1 || seen.has(id)) continue;
      seen.add(id);

      validItems.push({
        id,
        name,
        description,
        image,
        price,
        priceInMinorUnits: Math.round(price * 100),
        quantity: Math.min(quantity, MAX_CART_QUANTITY),
      });
    }

    return validItems;
  } catch {
    // Corrupted localStorage data — discard safely
    localStorage.removeItem(GUEST_CART_STORAGE_KEY);
    return [];
  }
}

function safeWriteGuestCart(items: CartItem[]): void {
  try {
    const minimal = items.map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description,
      image: item.image,
      price: item.price,
      quantity: item.quantity,
    }));
    localStorage.setItem(GUEST_CART_STORAGE_KEY, JSON.stringify(minimal));
  } catch {
    // Ignore storage quota errors
  }
}

function getOrCreateMergeKey(): string {
  try {
    const existing = localStorage.getItem(GUEST_MERGE_KEY_STORAGE);
    if (existing) return existing;
    const generated = `guest-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(GUEST_MERGE_KEY_STORAGE, generated);
    return generated;
  } catch {
    return `guest-${Date.now()}`;
  }
}

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItem[]>(() => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    return token ? [] : safeReadGuestCart();
  });
  const [inventoryNote, setInventoryNote] = useState(DEFAULT_INVENTORY_NOTE);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const mergingRef = useRef(false);
  const authEpochRef = useRef(0);
  const mutationVersionRef = useRef(0);

  const isResponseCurrent = useCallback((capturedEpoch: number, capturedToken: string) => {
    return (
      authEpochRef.current === capturedEpoch &&
      typeof window !== "undefined" &&
      localStorage.getItem("token") === capturedToken
    );
  }, []);

  const applyServerCart = useCallback((data: CartApiResponse) => {
    if (Array.isArray(data.items)) {
      setItems(data.items);
    }
    if (data.inventoryNote) {
      setInventoryNote(data.inventoryNote);
    }
  }, []);

  const refreshCart = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) return;
    const capturedEpoch = authEpochRef.current;
    const capturedMutationVersion = mutationVersionRef.current;

    try {
      const res = await fetch(`${API_BASE_URL}/api/cart`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as CartApiResponse;
      if (!isResponseCurrent(capturedEpoch, token)) return;
      // Do not overwrite immediate user cart edits made while refresh was in flight
      if (mutationVersionRef.current !== capturedMutationVersion) return;
      applyServerCart(data);
      setSyncError(null);
    } catch {
      // Keep current UI state on transient network failure
    }
  }, [applyServerCart, isResponseCurrent]);

  const syncCartAfterLogin = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token || mergingRef.current) return;

    mergingRef.current = true;
    setIsSyncing(true);
    setSyncError(null);
    // Bump epoch on new login sync to invalidate any previous account's in-flight responses
    authEpochRef.current += 1;
    const capturedEpoch = authEpochRef.current;
    const capturedMutationVersion = mutationVersionRef.current;

    try {
      const guestItems = safeReadGuestCart();
      if (guestItems.length > 0) {
        const mergeKey = getOrCreateMergeKey();
        const res = await fetch(`${API_BASE_URL}/api/cart/merge`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            items: guestItems.map((i) => ({ id: i.id, quantity: i.quantity })),
            mergeKey,
          }),
        });
        if (!isResponseCurrent(capturedEpoch, token)) return;
        if (res.ok) {
          const data = (await res.json()) as CartApiResponse;
          if (!isResponseCurrent(capturedEpoch, token)) return;
          localStorage.removeItem(GUEST_CART_STORAGE_KEY);
          localStorage.removeItem(GUEST_MERGE_KEY_STORAGE);
          if (mutationVersionRef.current === capturedMutationVersion) {
            applyServerCart(data);
          }
          setSyncError(null);
          return;
        }
        if (res.status === 401) {
          localStorage.removeItem("token");
          setSyncError("Session expired. Please sign in again before checkout.");
          return;
        }
        setSyncError("Unable to sync your cart right now. Please retry before checkout.");
        return;
      }
      await refreshCart();
    } catch {
      if (isResponseCurrent(capturedEpoch, token)) {
        // Leave guest cart & merge key intact for safe idempotent retry
        setSyncError("Network error while syncing your cart. Please retry before checkout.");
      }
    } finally {
      mergingRef.current = false;
      setIsSyncing(false);
    }
  }, [applyServerCart, isResponseCurrent, refreshCart]);

  // Hydrate authenticated cart on initial mount when token exists
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      void refreshCart();
    }
  }, [refreshCart]);

  // Persist guest cart changes to localStorage only when unauthenticated
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      safeWriteGuestCart(items);
    }
  }, [items]);

  const addItem = useCallback((item: Product, quantity = 1) => {
    if (!Number.isInteger(quantity) || quantity <= 0) return;
    mutationVersionRef.current += 1;
    const capturedEpoch = authEpochRef.current;

    setItems((prev) => {
      const existing = prev.find((i) => i.id === item.id);
      if (existing) {
        const nextQty = Math.min(existing.quantity + quantity, MAX_CART_QUANTITY);
        return prev.map((i) => (i.id === item.id ? { ...i, quantity: nextQty } : i));
      }
      return [...prev, { ...item, quantity: Math.min(quantity, MAX_CART_QUANTITY) }];
    });

    const token = localStorage.getItem("token");
    if (token) {
      void fetch(`${API_BASE_URL}/api/cart/items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: item.id, quantity }),
      })
        .then(async (res) => {
          if (res.ok && isResponseCurrent(capturedEpoch, token)) {
            const data = (await res.json()) as CartApiResponse;
            applyServerCart(data);
          }
        })
        .catch(() => {
          // Non-blocking sync failure
        });
    }
  }, [applyServerCart, isResponseCurrent]);

  const removeItem = useCallback((id: string) => {
    mutationVersionRef.current += 1;
    const capturedEpoch = authEpochRef.current;
    setItems((prev) => prev.filter((i) => i.id !== id));

    const token = localStorage.getItem("token");
    if (token) {
      void fetch(`${API_BASE_URL}/api/cart/items/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      })
        .then(async (res) => {
          if (res.ok && isResponseCurrent(capturedEpoch, token)) {
            const data = (await res.json()) as CartApiResponse;
            applyServerCart(data);
          }
        })
        .catch(() => {
          // Non-blocking sync failure
        });
    }
  }, [applyServerCart, isResponseCurrent]);

  const updateQuantity = useCallback((id: string, qty: number) => {
    if (qty <= 0) {
      removeItem(id);
      return;
    }

    mutationVersionRef.current += 1;
    const capturedEpoch = authEpochRef.current;
    const capped = Math.min(qty, MAX_CART_QUANTITY);
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, quantity: capped } : i)));

    const token = localStorage.getItem("token");
    if (token) {
      void fetch(`${API_BASE_URL}/api/cart/items/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ quantity: capped }),
      })
        .then(async (res) => {
          if (res.ok && isResponseCurrent(capturedEpoch, token)) {
            const data = (await res.json()) as CartApiResponse;
            applyServerCart(data);
          }
        })
        .catch(() => {
          // Non-blocking sync failure
        });
    }
  }, [applyServerCart, isResponseCurrent, removeItem]);

  const clearCart = useCallback(() => {
    mutationVersionRef.current += 1;
    setItems([]);
    const token = localStorage.getItem("token");
    if (token) {
      void fetch(`${API_BASE_URL}/api/cart`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {
        // Non-blocking sync failure
      });
    } else {
      localStorage.removeItem(GUEST_CART_STORAGE_KEY);
    }
  }, []);

  const resetCartOnLogout = useCallback(() => {
    // Invalidate any in-flight sync/refresh/mutation responses immediately
    authEpochRef.current += 1;
    mutationVersionRef.current += 1;
    mergingRef.current = false;
    setIsSyncing(false);
    setSyncError(null);
    setItems([]);
    localStorage.removeItem(GUEST_CART_STORAGE_KEY);
    localStorage.removeItem(GUEST_MERGE_KEY_STORAGE);
  }, []);

  const totalInMinorUnits = items.reduce((sum, i) => {
    const unitMinor = i.priceInMinorUnits !== undefined ? i.priceInMinorUnits : Math.round(i.price * 100);
    return sum + unitMinor * i.quantity;
  }, 0);
  const total = totalInMinorUnits / 100;
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        syncCartAfterLogin,
        resetCartOnLogout,
        refreshCart,
        total,
        totalInMinorUnits,
        itemCount,
        inventoryNote,
        isSyncing,
        syncError,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
};
