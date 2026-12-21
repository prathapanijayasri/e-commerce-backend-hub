const Order = require("../models/Order");
const { getProductsByCodes, serializeProduct, resolveProductCode } = require("./productService");

const MAX_ORDERS_ANALYZED = 50;

/**
 * Analyzes ONLY the authenticated customer's own bounded order history.
 * - Explicitly separates demo orders from paid orders (never treats demo spend as revenue).
 * - Never infers sensitive personal characteristics.
 * - Never returns full raw order history for LLM prompts.
 */
async function getCustomerOrderInsights(userId, { maxOrders = MAX_ORDERS_ANALYZED } = {}) {
    if (!userId) {
        return {
            analyzedOrderCount: 0,
            paidOrderCount: 0,
            demoOrderCount: 0,
            frequentProducts: [],
            frequentCategories: [],
            averageItemPriceInMinorUnits: null,
            reorderCandidates: [],
        };
    }

    const boundedLimit = Math.min(Math.max(Number(maxOrders) || MAX_ORDERS_ANALYZED, 1), 100);

    const orders = await Order.find({ userId, status: { $ne: "cancelled" } })
        .select("items total totalInMinorUnits paymentStatus status createdAt")
        .sort({ createdAt: -1 })
        .limit(boundedLimit)
        .lean();

    if (orders.length === 0) {
        return {
            analyzedOrderCount: 0,
            paidOrderCount: 0,
            demoOrderCount: 0,
            frequentProducts: [],
            frequentCategories: [],
            averageItemPriceInMinorUnits: null,
            reorderCandidates: [],
        };
    }

    let paidOrderCount = 0;
    let demoOrderCount = 0;
    const productStats = new Map();
    const itemPricesMinor = [];

    for (const order of orders) {
        if (order.paymentStatus === "paid") paidOrderCount += 1;
        else if (order.paymentStatus === "demo_unpaid") demoOrderCount += 1;

        for (const item of order.items || []) {
            const code = resolveProductCode(item.productCode || item.id);
            if (!code) continue;

            const qty = Number(item.quantity) || 1;
            const existing = productStats.get(code) || {
                productCode: code,
                name: item.name,
                orderCount: 0,
                totalQuantity: 0,
                lastOrderedAt: order.createdAt,
            };
            existing.orderCount += 1;
            existing.totalQuantity += qty;
            if (!existing.lastOrderedAt || order.createdAt > existing.lastOrderedAt) {
                existing.lastOrderedAt = order.createdAt;
            }
            productStats.set(code, existing);

            const unitMinor =
                item.unitPriceInMinorUnits !== undefined
                    ? item.unitPriceInMinorUnits
                    : Math.round((item.price || 0) * 100);
            if (unitMinor > 0) {
                itemPricesMinor.push(unitMinor);
            }
        }
    }

    // Hydrate live active coffee products so reorder suggestions use current prices & stock
    const productMap = await getProductsByCodes([...productStats.keys()], { includeArchived: false });
    const categoryCounts = new Map();

    const frequentProducts = [...productStats.values()]
        .filter((s) => productMap.has(s.productCode))
        .sort((a, b) => b.totalQuantity - a.totalQuantity || a.productCode.localeCompare(b.productCode));

    for (const stat of frequentProducts) {
        const prod = productMap.get(stat.productCode);
        if (!prod) continue;
        const cat = prod.category;
        categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + stat.totalQuantity);
    }

    const frequentCategories = [...categoryCounts.entries()]
        .map(([category, count]) => ({ category, count }))
        .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));

    const averageItemPriceInMinorUnits =
        itemPricesMinor.length > 0
            ? Math.round(itemPricesMinor.reduce((acc, v) => acc + v, 0) / itemPricesMinor.length)
            : null;

    // Reorder candidates: active & currently available in demo stock, revalidated live
    const reorderCandidates = frequentProducts
        .map((stat) => {
            const doc = productMap.get(stat.productCode);
            if (!doc || !doc.isAvailable || (doc.demoStock ?? 0) <= 0) return null;
            return {
                ...serializeProduct(doc),
                previousOrderCount: stat.orderCount,
                previousTotalQuantity: stat.totalQuantity,
                lastOrderedAt: stat.lastOrderedAt,
            };
        })
        .filter(Boolean)
        .slice(0, 4);

    return {
        analyzedOrderCount: orders.length,
        paidOrderCount,
        demoOrderCount,
        frequentProducts: frequentProducts.slice(0, 10),
        frequentCategories,
        averageItemPriceInMinorUnits,
        reorderCandidates,
    };
}

module.exports = {
    MAX_ORDERS_ANALYZED,
    getCustomerOrderInsights,
};
