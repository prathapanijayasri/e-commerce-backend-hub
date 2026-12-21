const { removeCartItem } = require("../../services/cartService");

async function removeFromCart(args, context) {
    const cart = await removeCartItem(
        context.user.id,
        args.productCode,
        "demo",
        { session: context.session || null }
    );
    return {
        ok: true,
        cartUpdated: true,
        removed: { productCode: args.productCode },
        cart,
        actions: cart.items.length > 0 ? [{ type: "VIEW_CART" }] : [],
    };
}

module.exports = removeFromCart;
