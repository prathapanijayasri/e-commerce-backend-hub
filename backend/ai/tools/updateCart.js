const { updateCartItemQuantity } = require("../../services/cartService");

async function updateCart(args, context) {
    const cart = await updateCartItemQuantity(
        context.user.id,
        args.productCode,
        args.quantity,
        "demo",
        { session: context.session || null }
    );

    return {
        ok: true,
        cartUpdated: true,
        updated: {
            productCode: args.productCode,
            quantity: args.quantity,
        },
        cart,
        actions: [{ type: "VIEW_CART" }],
    };
}

module.exports = updateCart;
