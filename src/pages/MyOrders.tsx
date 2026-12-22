import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Link, useNavigate } from "react-router-dom";
import { API_BASE_URL } from "@/config";

interface OrderItemRecord {
    id?: string;
    name: string;
    quantity: number;
    price: number;
}

interface OrderRecord {
    _id: string;
    orderNumber?: string;
    status?: string;
    items: OrderItemRecord[];
    total: number;
    paymentStatus?:
        | "demo_unpaid"
        | "pending"
        | "paid"
        | "test_paid"
        | "test_refund_pending"
        | "test_partially_refunded"
        | "test_refunded"
        | "failed";
    paymentId?: string | null;
    createdAt: string;
}

const MyOrders = () => {
    const [orders, setOrders] = useState<OrderRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();

    const fetchOrders = useCallback(async (token: string) => {
        try {
            const response = await fetch(
                `${API_BASE_URL}/api/orders/my-orders`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            const data = (await response.json()) as OrderRecord[] | { message?: string };

            if (response.status === 401) {
                localStorage.removeItem("token");
                toast.error("Session expired. Please login again.");
                navigate("/auth");
                return;
            }

            if (!response.ok) {
                const msg = !Array.isArray(data) && data.message ? data.message : "Failed to fetch orders";
                throw new Error(msg);
            }

            setOrders(Array.isArray(data) ? data : []);
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : "Failed to fetch orders");
        } finally {
            setLoading(false);
        }
    }, [navigate]);

    useEffect(() => {
        const token = localStorage.getItem("token");
        if (!token) {
            toast.error("Please login first");
            navigate("/auth");
            return;
        }
        fetchOrders(token);
    }, [navigate, fetchOrders]);

    if (loading) {
        return (
            <div className="min-h-screen bg-gradient-coffee flex items-center justify-center">
                <h2 className="text-white text-2xl">Loading...</h2>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gradient-coffee p-8">
            <div className="max-w-4xl mx-auto">
                <div className="flex justify-between items-center mb-8">
                    <h1 className="text-4xl text-gold font-bold">
                        My Orders
                    </h1>

                    <Link
                        to="/"
                        className="px-4 py-2 bg-gold text-black rounded-lg font-semibold"
                    >
                        Back Home
                    </Link>
                </div>

                {orders.length === 0 ? (
                    <div className="bg-card p-6 rounded-xl text-center">
                        <p className="text-white text-lg">
                            No orders found
                        </p>
                    </div>
                ) : (
                    <div className="space-y-6">
                        {orders.map((order) => (
                            <div
                                key={order._id}
                                className="bg-card p-6 rounded-xl shadow-lg"
                            >
                                <div className="flex justify-between mb-4">
                                    <div>
                                        <h3 className="text-gold text-xl font-bold">
                                            Order ID
                                        </h3>

                                        <p className="text-gray-300 text-sm">
                                            {order._id}
                                        </p>
                                    </div>

                                    <div className="text-right">
                                        <h3 className="text-gold text-xl font-bold">
                                            ₹{order.total}
                                        </h3>

                                        <p className="text-gray-300 text-sm">
                                            {new Date(
                                                order.createdAt
                                            ).toLocaleString()}
                                        </p>
                                        <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                                            <span className="inline-block px-2 py-0.5 rounded-full text-xs bg-gold/20 text-gold border border-gold/30">
                                                {order.paymentStatus === "paid"
                                                    ? "Paid"
                                                    : order.paymentStatus === "test_paid"
                                                    ? "Razorpay Test Mode — simulated payment verified"
                                                    : order.paymentStatus === "test_refund_pending"
                                                    ? "Test refund pending"
                                                    : order.paymentStatus === "test_partially_refunded"
                                                    ? "Test partially refunded"
                                                    : order.paymentStatus === "test_refunded"
                                                    ? "Test refund completed"
                                                    : order.paymentStatus === "demo_unpaid"
                                                    ? "Demo order — unpaid"
                                                    : "Payment status unavailable"}
                                            </span>
                                            <Link
                                                to={`/orders/${order._id}/track`}
                                                className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-gold text-primary-foreground hover:opacity-90"
                                            >
                                                {order.status ? "Track Order" : "View Details"}
                                            </Link>
                                        </div>
                                    </div>
                                </div>

                                <hr className="border-gray-700 mb-4" />

                                <div className="space-y-2">
                                    {order.items.map((item, index) => (
                                        <div
                                            key={item.id || index}
                                            className="flex justify-between text-white"
                                        >
                                            <span>
                                                {item.name} × {item.quantity}
                                            </span>

                                            <span>
                                                ₹{item.price * item.quantity}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

export default MyOrders;
