import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Link, useNavigate } from "react-router-dom";
import { API_BASE_URL } from "@/config";

const MyOrders = () => {
    const [orders, setOrders] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();

    useEffect(() => {
        const token = localStorage.getItem("token");
        if (!token) {
            toast.error("Please login first");
            navigate("/auth");
            return;
        }
        fetchOrders();
    }, [navigate]);

    const fetchOrders = async () => {
        try {
            const token = localStorage.getItem("token");

            const response = await fetch(
                `${API_BASE_URL}/api/orders/my-orders`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message);
            }

            setOrders(data);
        } catch (err: any) {
            toast.error(err.message);
        } finally {
            setLoading(false);
        }
    };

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
                                    </div>
                                </div>

                                <hr className="border-gray-700 mb-4" />

                                <div className="space-y-2">
                                    {order.items.map(
                                        (item: any, index: number) => (
                                            <div
                                                key={index}
                                                className="flex justify-between text-white"
                                            >
                                                <span>
                                                    {item.name} × {item.quantity}
                                                </span>

                                                <span>
                                                    ₹{item.price * item.quantity}
                                                </span>
                                            </div>
                                        )
                                    )}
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