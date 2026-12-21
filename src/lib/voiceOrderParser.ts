import { Product, isProductOrderable } from "@/types/product";

export const MAX_VOICE_ORDER_QUANTITY = 20;

const NUMBER_WORDS: Record<string, number> = {
  zero: 0,
  one: 1,
  a: 1,
  an: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
};

export interface ParsedVoiceOrder {
  item: Product;
  qty: number;
}

export interface RejectedVoiceOrder {
  item: Product;
  qty: number;
  reason: string;
}

export interface VoiceOrderParseResult {
  orders: ParsedVoiceOrder[];
  rejected: RejectedVoiceOrder[];
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildNameVariants(item: Product): string[] {
  const base = item.name.toLowerCase();
  const variants = [base];
  if (base.includes(" ")) {
    variants.push(base.replace(/\s+/g, ""));
  }
  return variants;
}

/**
 * Parses spoken drink orders into validated menu item quantities.
 *
 * - Matches longer product names BEFORE shorter names (e.g., "iced matcha latte"
 *   and "chai latte" before "latte") to prevent overlapping false positives.
 * - Uses word boundaries and removes matched spans from the working transcript.
 * - Caps valid quantities at MAX_VOICE_ORDER_QUANTITY (20) and reports rejected ones.
 * - Rejects unavailable / out-of-stock products from the live database catalog.
 */
export function parseVoiceOrders(transcript: string, catalog: Product[]): VoiceOrderParseResult {
  let remaining = ` ${transcript.toLowerCase()} `;
  const orders: ParsedVoiceOrder[] = [];
  const rejected: RejectedVoiceOrder[] = [];
  const seenIds = new Set<string>();

  // Expand all (item, variant) pairs and sort strictly longest variant first
  const candidates = catalog
    .flatMap((item) =>
      buildNameVariants(item).map((variant) => ({
        item,
        variant,
      }))
    )
    .sort((a, b) => b.variant.length - a.variant.length);

  const numberWordAlternation = Object.keys(NUMBER_WORDS)
    .sort((a, b) => b.length - a.length)
    .map(escapeRegex)
    .join("|");

  for (const { item, variant } of candidates) {
    if (seenIds.has(item.id)) continue;

    const escapedVariant = escapeRegex(variant);
    // Allow optional simple plural "s" (e.g., "chai lattes", "espressos")
    const nameGroup = `${escapedVariant}s?`;

    // Match optional leading quantity (digits including negative OR number word) + product name
    const pattern = new RegExp(
      `(?:(?:^|\\s)(-?\\d+|${numberWordAlternation})\\s+)?\\b(${nameGroup})\\b`,
      "gi"
    );

    const match = pattern.exec(remaining);
    if (!match) continue;

    const rawQty = match[1];
    let qty = 1;

    if (rawQty !== undefined) {
      if (/^-?\d+$/.test(rawQty)) {
        qty = Number.parseInt(rawQty, 10);
      } else if (Object.prototype.hasOwnProperty.call(NUMBER_WORDS, rawQty)) {
        qty = NUMBER_WORDS[rawQty];
      }
    }

    // Blank out the matched span so shorter names cannot re-match inside it
    const matchStart = match.index;
    const matchEnd = match.index + match[0].length;
    remaining =
      remaining.slice(0, matchStart) +
      " ".repeat(matchEnd - matchStart) +
      remaining.slice(matchEnd);

    seenIds.add(item.id);

    if (!isProductOrderable(item)) {
      rejected.push({
        item,
        qty,
        reason: `${item.name} is currently out of stock or unavailable.`,
      });
    } else if (qty <= 0) {
      rejected.push({
        item,
        qty,
        reason: `Quantity for ${item.name} must be at least 1.`,
      });
    } else if (qty > MAX_VOICE_ORDER_QUANTITY) {
      rejected.push({
        item,
        qty,
        reason: `Maximum quantity is ${MAX_VOICE_ORDER_QUANTITY} per item (requested ${qty} ${item.name}).`,
      });
    } else {
      orders.push({ item, qty });
    }
  }

  return { orders, rejected };
}
