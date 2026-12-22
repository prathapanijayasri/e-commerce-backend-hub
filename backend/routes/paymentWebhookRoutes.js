const express = require("express");
const { processRazorpayWebhook } = require("../services/payments/paymentWebhookService");
const { RazorpayTestClient } = require("../services/payments/razorpayClient");

/**
 * Raw-body Razorpay webhook route.
 * MUST be registered BEFORE global express.json() in backend/app.js.
 * Authenticated via x-razorpay-signature + dedicated RAZORPAY_WEBHOOK_SECRET (NOT JWT).
 */
function createRazorpayWebhookHandler({ paymentClient, paymentConfigOverride } = {}) {
    const client = paymentClient || new RazorpayTestClient(paymentConfigOverride || null);

    return [
        express.raw({ type: "application/json", limit: "256kb" }),
        async (req, res, next) => {
            res.set("Cache-Control", "private, no-store");
            try {
                const result = await processRazorpayWebhook({
                    rawBody: req.body,
                    signature: req.header("x-razorpay-signature"),
                    eventIdHeader: req.header("x-razorpay-event-id"),
                    client,
                });
                return res.status(200).json({ received: true, ...result });
            } catch (err) {
                return next(err);
            }
        },
    ];
}

module.exports = {
    createRazorpayWebhookHandler,
};
