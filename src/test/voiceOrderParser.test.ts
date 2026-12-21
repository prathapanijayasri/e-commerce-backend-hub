import { describe, it, expect } from "vitest";
import { menuItems } from "@/data/menuItems";
import { parseVoiceOrders, MAX_VOICE_ORDER_QUANTITY } from "@/lib/voiceOrderParser";

describe("Voice Order Parser", () => {
  it('parses "One iced matcha latte" as ONLY one Iced Matcha Latte (no duplicate Latte)', () => {
    const result = parseVoiceOrders("One iced matcha latte", menuItems);
    expect(result.rejected).toHaveLength(0);
    expect(result.orders).toHaveLength(1);
    expect(result.orders[0].item.id).toBe("iced-matcha");
    expect(result.orders[0].qty).toBe(1);
  });

  it('parses "Two chai lattes" as ONLY two Chai Lattes (no duplicate Latte)', () => {
    const result = parseVoiceOrders("Two chai lattes", menuItems);
    expect(result.rejected).toHaveLength(0);
    expect(result.orders).toHaveLength(1);
    expect(result.orders[0].item.id).toBe("chai-latte");
    expect(result.orders[0].qty).toBe(2);
  });

  it('parses "Two espresso and one cappuccino"', () => {
    const result = parseVoiceOrders("Two espresso and one cappuccino", menuItems);
    expect(result.rejected).toHaveLength(0);
    expect(result.orders).toHaveLength(2);

    const byId = Object.fromEntries(result.orders.map((o) => [o.item.id, o.qty]));
    expect(byId).toEqual({
      espresso: 2,
      cappuccino: 1,
    });
  });

  it('parses "One latte and one iced matcha latte" as one of each product', () => {
    const result = parseVoiceOrders("One latte and one iced matcha latte", menuItems);
    expect(result.rejected).toHaveLength(0);
    expect(result.orders).toHaveLength(2);

    const byId = Object.fromEntries(result.orders.map((o) => [o.item.id, o.qty]));
    expect(byId).toEqual({
      latte: 1,
      "iced-matcha": 1,
    });
  });

  it('rejects "100 espresso" with a clear maximum quantity message', () => {
    const result = parseVoiceOrders("100 espresso", menuItems);
    expect(result.orders).toHaveLength(0);
    expect(result.rejected).toHaveLength(1);
    expect(result.rejected[0].item.id).toBe("espresso");
    expect(result.rejected[0].qty).toBe(100);
    expect(result.rejected[0].reason).toContain(`Maximum quantity is ${MAX_VOICE_ORDER_QUANTITY}`);
  });

  it("rejects zero and negative quantities", () => {
    const zeroResult = parseVoiceOrders("0 espresso", menuItems);
    expect(zeroResult.orders).toHaveLength(0);
    expect(zeroResult.rejected).toHaveLength(1);

    const negativeResult = parseVoiceOrders("-2 mocha", menuItems);
    expect(negativeResult.orders).toHaveLength(0);
    expect(negativeResult.rejected).toHaveLength(1);
  });

  it("does not match partial words or unrelated phrases", () => {
    const result = parseVoiceOrders("hello there, what is the weather today", menuItems);
    expect(result.orders).toHaveLength(0);
    expect(result.rejected).toHaveLength(0);
  });
});
