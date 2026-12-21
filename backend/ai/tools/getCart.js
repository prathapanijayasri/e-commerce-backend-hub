const { getCartForUser } = require("../../services/cartService");

async function getCart(_args, context) {
    const cart = await getCartForUser(context.user.id, "demo");
    return {
        ok: true,
        cart,
        actions: cart.items.length > 0 ? [{ type: "VIEW_CART" }] : [],
    };
}

module.exports = getCart;
