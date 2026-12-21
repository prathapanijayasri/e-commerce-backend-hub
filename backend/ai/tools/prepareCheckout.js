const { getCartForUser } = require("../../services/cartService");

/**
 * Prepares the authenticated customer's cart for review.
 * IMPORTANT: NEVER creates an order, deducts inventory, or processes payment.
 */
async function prepareCheckout(_args, context) {
    const cart = await getCartForUser(context.user.id, "demo");

    if (cart.items.length === 0) {
        return {
            ok: false,
            error: "Your cart is empty. Add items before preparing checkout.",
            cart,
        };
    }

    const unavailableItems = cart.items.filter((i) => !i.available || Boolean(i.issue));
    const canProceed = unavailableItems.length === 0;

    return {
        ok: true,
        readyForReview: canProceed,
        paymentMode: "demo_unpaid",
        orderCreated: false,
        inventoryDeducted: false,
        summary: {
            itemCount: cart.itemCount,
            total: cart.total,
            totalInMinorUnits: cart.totalInMinorUnits,
            currency: "INR",
            items: cart.items.map((i) => ({
                productCode: i.productCode,
                name: i.name,
                quantity: i.quantity,
                unitPriceInMinorUnits: i.priceInMinorUnits,
                lineTotalInMinorUnits: i.lineTotalInMinorUnits,
                available: i.available,
                issue: i.issue,
            })),
        },
        unavailableItems: unavailableItems.map((i) => ({
            productCode: i.productCode,
            name: i.name,
            issue: i.issue,
            availableStock: i.availableStock,
        })),
        cart,
        note: canProceed
            ? "No order has been placed and no stock has been deducted. Review and confirm on the checkout page (demo mode — no real payment)."
            : "Some items in your cart are unavailable or exceed stock. Please adjust your cart before checkout.",
        actions: canProceed ? [{ type: "REVIEW_CHECKOUT" }] : [{ type: "VIEW_CART" }],
    };
}

module.exports = prepareCheckout;
