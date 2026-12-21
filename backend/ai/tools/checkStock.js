const { getProductByIdentifier } = require("../../services/productService");

async function checkStock(args) {
    const product = await getProductByIdentifier(args.productCode, { includeArchived: false });
    if (!product) {
        return {
            ok: false,
            status: "not_found",
            error: `Product "${args.productCode}" was not found on our active menu.`,
        };
    }

    const availableStock = product.demoStock ?? 0;
    const isAvailable = Boolean(product.isAvailable) && availableStock >= args.quantity;

    return {
        ok: true,
        productCode: product.productCode,
        name: product.name,
        requestedQuantity: args.quantity,
        availableStock,
        inventoryPool: "demo",
        status: availableStock === 0 ? "out_of_stock" : isAvailable ? "available" : "insufficient_stock",
        reservationNote: "Checking availability does not reserve stock. Availability is rechecked at checkout.",
    };
}

module.exports = checkStock;
