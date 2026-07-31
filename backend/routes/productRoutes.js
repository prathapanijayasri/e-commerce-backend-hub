const router = require("express").Router();
const Product = require("../models/Product");

// Add Product
router.post("/", async (req, res) => {
    try {
        const product = await Product.create(req.body);

        res.status(201).json(product);
    } catch (err) {
        res.status(500).json({
            error: err.message,
        });
    }
});

// Get All Products
router.get("/", async (req, res) => {
    try {
        const products = await Product.find();

        res.status(200).json(products);
    } catch (err) {
        res.status(500).json({
            error: err.message,
        });
    }
});

module.exports = router;