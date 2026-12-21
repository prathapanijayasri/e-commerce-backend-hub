import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { CartProvider, useCart } from "@/context/CartContext";
import { menuItems } from "@/data/menuItems";

const espresso = menuItems.find((i) => i.id === "espresso")!; // ₹250
const cappuccino = menuItems.find((i) => i.id === "cappuccino")!; // ₹350

function wrapper({ children }: { children: React.ReactNode }) {
  return <CartProvider>{children}</CartProvider>;
}

describe("CartContext", () => {
  beforeEach(() => {
    localStorage.clear();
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
});
