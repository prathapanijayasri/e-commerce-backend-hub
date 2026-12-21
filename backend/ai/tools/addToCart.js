const { addCartItem } = require("../../services/cartService");

async function addToCart(args, context) {
    const cart = await addCartItem(
        context.user.id,
        args.productCode,
        args.quantity,
        "demo",
        { session: context.session || null }
    );
    return {
        ok: true,
        cartUpdated: true,
        added: {
            productCode: args.productCode,
            quantity: args.quantity,
        },
        cart,
        actions: [{ type: "VIEW_CART" }],
    };
}

module.exports = addToCart;
