import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { CartProvider, useCart } from "@/context/CartContext";
import { menuItems } from "@/data/menuItems";

const espresso = menuItems.find((i) => i.id === "espresso")!; // ₹250
const cappuccino = menuItems.find((i) => i.id === "cappuccino")!; // ₹350

function wrapper({ children }: { children: React.ReactNode }) {
  return <CartProvider>{children}</CartProvider>;
}

describe("CartContext", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });
  it("adds items, batches quantities, and calculates totals accurately", () => {
    const { result } = renderHook(() => useCart(), { wrapper });

    act(() => {
      result.current.addItem(espresso);
      result.current.addItem(cappuccino, 2);
    });

    expect(result.current.items).toHaveLength(2);
    expect(result.current.itemCount).toBe(3);
    expect(result.current.total).toBe(250 + 350 * 2); // 950
  });

  it("increments quantity when adding an existing item", () => {
    const { result } = renderHook(() => useCart(), { wrapper });

    act(() => {
      result.current.addItem(espresso, 2);
      result.current.addItem(espresso, 3);
    });

    expect(result.current.items).toHaveLength(1);
    expect(result.current.items[0].quantity).toBe(5);
    expect(result.current.total).toBe(1250);
  });

  it("updates quantity and removes item when quantity <= 0", () => {
    const { result } = renderHook(() => useCart(), { wrapper });

    act(() => {
      result.current.addItem(espresso, 2);
      result.current.updateQuantity(espresso.id, 4);
    });
    expect(result.current.items[0].quantity).toBe(4);
    expect(result.current.total).toBe(1000);

    act(() => {
      result.current.updateQuantity(espresso.id, 0);
    });
    expect(result.current.items).toHaveLength(0);
    expect(result.current.total).toBe(0);
  });

  it("removes items and clears the cart", () => {
    const { result } = renderHook(() => useCart(), { wrapper });

    act(() => {
      result.current.addItem(espresso);
      result.current.addItem(cappuccino);
      result.current.removeItem(espresso.id);
    });
    expect(result.current.items).toHaveLength(1);
    expect(result.current.items[0].id).toBe(cappuccino.id);

    act(() => {
      result.current.clearCart();
    });
    expect(result.current.items).toHaveLength(0);
    expect(result.current.itemCount).toBe(0);
    expect(result.current.total).toBe(0);
  });

  it("ignores late syncCartAfterLogin responses after logout (no cart leakage)", async () => {
    localStorage.setItem(
      "sip_and_soothe_guest_cart",
      JSON.stringify([{ id: espresso.id, name: espresso.name, description: "", image: "", price: 250, quantity: 1 }])
    );
    localStorage.setItem("token", "user-a-token");

    let resolveMerge!: (val: unknown) => void;
    global.fetch = vi.fn().mockReturnValue(
      new Promise((resolve) => {
        resolveMerge = resolve;
      })
    ) as unknown as typeof fetch;

    const { result } = renderHook(() => useCart(), { wrapper });
    let syncPromise!: Promise<void>;
    act(() => {
      syncPromise = result.current.syncCartAfterLogin();
    });
    expect(result.current.isSyncing).toBe(true);

    // User logs out while merge is still in flight
    act(() => {
      localStorage.removeItem("token");
      result.current.resetCartOnLogout();
    });
    expect(result.current.items).toHaveLength(0);
    expect(result.current.isSyncing).toBe(false);

    // Late merge response arrives for User A — MUST be ignored
    await act(async () => {
      resolveMerge({
        ok: true,
        json: async () => ({
          items: [{ ...espresso, quantity: 3 }],
          total: 750,
          totalInMinorUnits: 75000,
          itemCount: 3,
        }),
      });
      await syncPromise;
    });

    expect(result.current.items).toHaveLength(0);
  });

  it("preserves immediate addItem edits made while syncCartAfterLogin is in flight", async () => {
    localStorage.setItem(
      "sip_and_soothe_guest_cart",
      JSON.stringify([{ id: espresso.id, name: espresso.name, description: "", image: "", price: 250, quantity: 1 }])
    );
    localStorage.setItem("token", "user-a-token");

    let resolveMerge!: (val: unknown) => void;
    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes("/api/cart/merge")) {
        return new Promise((resolve) => {
          resolveMerge = resolve;
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ items: [{ ...cappuccino, quantity: 1 }], total: 350, totalInMinorUnits: 35000, itemCount: 1 }),
      });
    }) as unknown as typeof fetch;

    const { result } = renderHook(() => useCart(), { wrapper });
    let syncPromise!: Promise<void>;
    act(() => {
      syncPromise = result.current.syncCartAfterLogin();
    });

    // User immediately adds cappuccino while merge is in flight
    act(() => {
      result.current.addItem(cappuccino, 1);
    });

    await act(async () => {
      resolveMerge({
        ok: true,
        json: async () => ({
          items: [{ ...espresso, quantity: 1 }],
          total: 250,
          totalInMinorUnits: 25000,
          itemCount: 1,
        }),
      });
      await syncPromise;
    });

    expect(result.current.items.some((i) => i.id === cappuccino.id)).toBe(true);
  });

  it("records syncError and preserves guest cart for idempotent retry when sync fails", async () => {
    localStorage.setItem(
      "sip_and_soothe_guest_cart",
      JSON.stringify([{ id: espresso.id, name: espresso.name, description: "", image: "", price: 250, quantity: 1 }])
    );
    localStorage.setItem("token", "user-a-token");
    global.fetch = vi.fn().mockRejectedValue(new Error("Network down")) as unknown as typeof fetch;

    const { result } = renderHook(() => useCart(), { wrapper });
    await act(async () => {
      await result.current.syncCartAfterLogin();
    });

    expect(result.current.isSyncing).toBe(false);
    expect(result.current.syncError).toMatch(/syncing your cart/i);
    expect(localStorage.getItem("sip_and_soothe_guest_cart")).not.toBeNull();
    expect(localStorage.getItem("sip_and_soothe_guest_merge_key")).not.toBeNull();
  });
});
