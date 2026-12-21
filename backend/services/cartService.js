const Cart = require("../models/Cart");
const { AppError } = require("../middleware/errorHandler");
const {
    resolveProductCode,
    getProductDocumentByIdentifier,
    getProductsByCodes,
    getEffectiveOrderableStock,
} = require("./productService");

const MAX_QUANTITY_PER_ITEM = 20;
const MAX_MERGED_GUEST_IDS = 20;

async function hydrateCart(cartDoc, inventoryPool = "demo") {
    const rawItems = cartDoc?.items || [];
    if (rawItems.length === 0) {
        return {
            items: [],
            totalInMinorUnits: 0,
            total: 0,
            itemCount: 0,
            currency: "INR",
            inventoryNote: "Cart items do not reserve stock. Availability is rechecked at checkout.",
        };
    }

    const productMap = await getProductsByCodes(
        rawItems.map((i) => i.productCode),
        { includeArchived: true }
    );

    let totalInMinorUnits = 0;
    let itemCount = 0;

    const items = rawItems.map((entry) => {
        const product = productMap.get(entry.productCode);
        if (!product || product.status === "archived" || !product.isAvailable) {
            return {
                id: entry.productCode,
                productCode: entry.productCode,
                name: product ? product.name : entry.productCode,
                image: product ? product.image : "",
                quantity: entry.quantity,
                priceInMinorUnits: product ? product.priceInMinorUnits : 0,
                price: product ? product.priceInMinorUnits / 100 : 0,
                lineTotalInMinorUnits: 0,
                lineTotal: 0,
                available: false,
                availableStock: 0,
                issue: "unavailable",
            };
        }

        const availableStock = getEffectiveOrderableStock(product, inventoryPool);
        const unitMinor = product.priceInMinorUnits;
        const lineMinor = unitMinor * entry.quantity;
        totalInMinorUnits += lineMinor;
        itemCount += entry.quantity;

        let issue = null;
        if (availableStock <= 0) issue = "out_of_stock";
        else if (entry.quantity > availableStock) issue = "insufficient_stock";

        return {
            id: product.productCode,
            productCode: product.productCode,
            name: product.name,
            description: product.description,
            image: product.image,
            category: product.category,
            quantity: entry.quantity,
            priceInMinorUnits: unitMinor,
            price: unitMinor / 100,
            lineTotalInMinorUnits: lineMinor,
            lineTotal: lineMinor / 100,
            available: availableStock > 0,
            availableStock,
            stock: product.stock,
            demoStock: product.demoStock,
            issue,
        };
    });

    return {
        items,
        totalInMinorUnits,
        total: totalInMinorUnits / 100,
        itemCount,
        currency: "INR",
        inventoryNote: "Cart items do not reserve stock. Availability is rechecked at checkout.",
    };
}

async function getCartForUser(userId, inventoryPool = "demo") {
    const cart = await Cart.findOne({ userId }).lean();
    return hydrateCart(cart, inventoryPool);
}

async function addCartItem(userId, rawProductCode, quantity, inventoryPool = "demo", { session = null } = {}) {
    const productCode = resolveProductCode(rawProductCode);
    const product = await getProductDocumentByIdentifier(productCode);

    if (!product || product.status === "archived") {
        throw new AppError(404, `Product not found: ${rawProductCode}`, "PRODUCT_NOT_FOUND");
    }
    if (!product.isAvailable) {
        throw new AppError(409, `${product.name} is currently unavailable.`, "PRODUCT_UNAVAILABLE");
    }

    const availableStock = getEffectiveOrderableStock(product, inventoryPool);
    if (availableStock <= 0) {
        throw new AppError(409, `${product.name} is currently out of stock.`, "OUT_OF_STOCK");
    }

    let cart = await Cart.findOne({ userId }).session(session || null);
    if (!cart) {
        cart = new Cart({ userId, items: [] });
    }

    const existing = cart.items.find((i) => i.productCode === product.productCode);
    const nextQuantity = (existing ? existing.quantity : 0) + quantity;

    if (nextQuantity > MAX_QUANTITY_PER_ITEM) {
        throw new AppError(
            400,
            `Quantity cannot exceed ${MAX_QUANTITY_PER_ITEM} per product.`,
            "MAX_QUANTITY_EXCEEDED"
        );
    }

    if (nextQuantity > availableStock) {
        throw new AppError(
            409,
            `Insufficient stock for ${product.name}. Available: ${availableStock}.`,
            "INSUFFICIENT_STOCK"
        );
    }

    if (existing) {
        existing.quantity = nextQuantity;
    } else {
        cart.items.push({ productCode: product.productCode, quantity: nextQuantity });
    }

    await cart.save(session ? { session } : undefined);
    return hydrateCart(cart.toObject(), inventoryPool);
}

async function updateCartItemQuantity(userId, rawProductCode, quantity, inventoryPool = "demo", { session = null } = {}) {
    const productCode = resolveProductCode(rawProductCode);
    const product = await getProductDocumentByIdentifier(productCode);

    if (!product || product.status === "archived") {
        throw new AppError(404, `Product not found: ${rawProductCode}`, "PRODUCT_NOT_FOUND");
    }
    if (!product.isAvailable) {
        throw new AppError(409, `${product.name} is currently unavailable.`, "PRODUCT_UNAVAILABLE");
    }

    const availableStock = getEffectiveOrderableStock(product, inventoryPool);
    if (quantity > availableStock) {
        throw new AppError(
            409,
            `Insufficient stock for ${product.name}. Available: ${availableStock}.`,
            "INSUFFICIENT_STOCK"
        );
    }

    const cart = await Cart.findOne({ userId }).session(session || null);
    if (!cart) {
        throw new AppError(404, "Cart item not found.", "CART_ITEM_NOT_FOUND");
    }

    const existing = cart.items.find((i) => i.productCode === product.productCode);
    if (!existing) {
        throw new AppError(404, "Cart item not found.", "CART_ITEM_NOT_FOUND");
    }

    existing.quantity = quantity;
    await cart.save(session ? { session } : undefined);
    return hydrateCart(cart.toObject(), inventoryPool);
}

async function removeCartItem(userId, rawProductCode, inventoryPool = "demo", { session = null } = {}) {
    const productCode = resolveProductCode(rawProductCode);
    const cart = await Cart.findOne({ userId }).session(session || null);
    if (!cart) {
        return hydrateCart(null, inventoryPool);
    }

    cart.items = cart.items.filter((i) => i.productCode !== productCode);
    await cart.save(session ? { session } : undefined);
    return hydrateCart(cart.toObject(), inventoryPool);
}

async function clearCart(userId, inventoryPool = "demo") {
    await Cart.findOneAndUpdate({ userId }, { $set: { items: [] } }, { upsert: false });
    return hydrateCart(null, inventoryPool);
}

/**
 * Merges a guest localStorage cart into the authenticated user's MongoDB cart.
 * Protected against duplicate merges on retries via mergeKey.
 */
async function mergeGuestCart(userId, guestItems, mergeKey, inventoryPool = "demo") {
    let cart = await Cart.findOne({ userId });
    if (!cart) {
        cart = new Cart({ userId, items: [], mergedGuestIds: [] });
    }

    if (mergeKey && cart.mergedGuestIds.includes(mergeKey)) {
        return hydrateCart(cart.toObject(), inventoryPool);
    }

    const productMap = await getProductsByCodes(guestItems.map((i) => i.id));

    for (const entry of guestItems) {
        const productCode = resolveProductCode(entry.id);
        const product = productMap.get(productCode);
        if (!product || product.status !== "active" || !product.isAvailable) continue;

        const availableStock = getEffectiveOrderableStock(product, inventoryPool);
        if (availableStock <= 0) continue;

        const existing = cart.items.find((i) => i.productCode === productCode);
        const desiredQty = (existing ? existing.quantity : 0) + entry.quantity;
        const cappedQty = Math.min(desiredQty, MAX_QUANTITY_PER_ITEM, availableStock);

        if (cappedQty <= 0) continue;

        if (existing) {
            existing.quantity = cappedQty;
        } else {
            cart.items.push({ productCode, quantity: cappedQty });
        }
    }

    if (mergeKey) {
        cart.mergedGuestIds = [...cart.mergedGuestIds, mergeKey].slice(-MAX_MERGED_GUEST_IDS);
    }

    await cart.save();
    return hydrateCart(cart.toObject(), inventoryPool);
}

module.exports = {
    MAX_QUANTITY_PER_ITEM,
    getCartForUser,
    addCartItem,
    updateCartItemQuantity,
    removeCartItem,
    clearCart,
    mergeGuestCart,
};
