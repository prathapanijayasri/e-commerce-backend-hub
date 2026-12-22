/**
 * Centralized metric definition registry for Sip & Soothe AI Business Analyst.
 * Guarantees consistent labels, units, and revenue/demo distinctions everywhere.
 */
const METRIC_DEFINITIONS = Object.freeze({
    total_orders: {
        id: "total_orders",
        label: "Total Orders",
        unit: "orders",
        definition: "All recorded order documents whose createdAt falls inside the selected date range (inclusive start, exclusive end).",
    },
    active_orders: {
        id: "active_orders",
        label: "Active Orders",
        unit: "orders",
        definition: "Orders in placed, confirmed, preparing, or ready_for_pickup fulfillment states.",
    },
    completed_orders: {
        id: "completed_orders",
        label: "Completed Orders",
        unit: "orders",
        definition: "Orders explicitly recorded with fulfillment status = completed (excludes legacy unknown orders).",
    },
    cancelled_orders: {
        id: "cancelled_orders",
        label: "Cancelled Orders",
        unit: "orders",
        definition: "Orders explicitly recorded with fulfillment status = cancelled.",
    },
    legacy_unknown_orders: {
        id: "legacy_unknown_orders",
        label: "Legacy Unknown Orders",
        unit: "orders",
        definition: "Historical pre-Phase-2 orders missing status or paymentStatus; excluded from fulfillment and revenue rates.",
    },
    demo_orders: {
        id: "demo_orders",
        label: "Demo Orders",
        unit: "orders",
        definition: "Orders created via demo checkout with paymentStatus = demo_unpaid. Not paid sales.",
    },
    demo_order_value: {
        id: "demo_order_value",
        label: "Demo Order Value",
        unit: "INR",
        definition: "Non-cancelled order value from demo_unpaid orders computed from stored minor-unit snapshots. NOT real revenue.",
    },
    verified_paid_revenue: {
        id: "verified_paid_revenue",
        label: "Verified Paid Revenue",
        unit: "INR",
        definition: "Non-cancelled orders with paymentStatus = paid. Currently zero unless verified live payment records exist.",
    },
    average_order_value: {
        id: "average_order_value",
        label: "Average Demo Order Value",
        unit: "INR",
        definition: "Non-cancelled demo order value divided by non-cancelled demo order count (null when count is 0).",
    },
    total_ordered_quantity: {
        id: "total_ordered_quantity",
        label: "Ordered Item Units",
        unit: "units",
        definition: "Sum of item quantities across non-cancelled qualifying orders.",
    },
    unique_customers: {
        id: "unique_customers",
        label: "Unique Ordering Customers",
        unit: "customers",
        definition: "Distinct userId accounts placing at least one qualifying order in the selected range.",
    },
    cancellation_rate: {
        id: "cancellation_rate",
        label: "Cancellation Rate",
        unit: "percent",
        definition: "Cancelled eligible orders divided by all eligible orders with known status in the same range (null when denominator is 0).",
    },
    repeat_customer_rate: {
        id: "repeat_customer_rate",
        label: "Returning Customer Share",
        unit: "percent",
        definition: "Share of ordering customers in the range who placed an earlier qualifying order before the range start (not a cohort retention rate).",
    },
    low_stock_products: {
        id: "low_stock_products",
        label: "Low Demo Stock Products",
        unit: "products",
        definition: "Active canonical coffee products whose demoStock is above 0 and at or below lowStockThreshold.",
    },
    profit_unavailable: {
        id: "profit_unavailable",
        label: "Profit",
        unit: "unavailable",
        definition: "Profit cannot be calculated because cost-of-goods data is unavailable.",
    },
});

const PROFIT_UNAVAILABLE_MESSAGE = "Profit cannot be calculated because cost-of-goods data is unavailable.";
const DEFAULT_ANALYTICAL_LOW_STOCK_THRESHOLD = 10;
const MIN_CUSTOMER_SEGMENT_SIZE = 3;
const MAX_BASKET_ITEMS = 30;
const AGGREGATION_MAX_TIME_MS = 10000;

module.exports = {
    METRIC_DEFINITIONS,
    PROFIT_UNAVAILABLE_MESSAGE,
    DEFAULT_ANALYTICAL_LOW_STOCK_THRESHOLD,
    MIN_CUSTOMER_SEGMENT_SIZE,
    MAX_BASKET_ITEMS,
    AGGREGATION_MAX_TIME_MS,
};
