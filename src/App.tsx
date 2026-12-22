import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { CartProvider } from "@/context/CartContext";

import Index from "./pages/Index";
import Auth from "./pages/Auth";
import Checkout from "./pages/Checkout";
import MyOrders from "./pages/MyOrders";
import Preferences from "./pages/Preferences";
import NotFound from "./pages/NotFound";

// Lazy-load AI Barista widget so it never blocks initial storefront paint
const ChatBot = lazy(() => import("./components/ChatBot"));
const OrderTracking = lazy(() => import("./pages/OrderTracking"));
const PaymentStatus = lazy(() => import("./pages/PaymentStatus"));

// Lazy-loaded admin portal so storefront bundle stays lean
const AdminLayout = lazy(() => import("./layouts/AdminLayout"));
const AdminDashboard = lazy(() => import("./pages/admin/Dashboard"));
const AdminProducts = lazy(() => import("./pages/admin/Products"));
const AdminOrders = lazy(() => import("./pages/admin/Orders"));
const AdminPayments = lazy(() => import("./pages/admin/Payments"));
const AdminInventory = lazy(() => import("./pages/admin/Inventory"));
const AdminCustomers = lazy(() => import("./pages/admin/Customers"));
const AdminAnalytics = lazy(() => import("./pages/admin/Analytics"));
const AdminAiAnalyst = lazy(() => import("./pages/admin/AiAnalyst"));
const AdminAuditLogs = lazy(() => import("./pages/admin/AuditLogs"));
const AdminSettings = lazy(() => import("./pages/admin/Settings"));

const queryClient = new QueryClient();

const AdminFallback = () => (
  <div className="min-h-screen bg-background flex items-center justify-center text-muted-foreground text-sm">
    Loading admin portal…
  </div>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <CartProvider>
        <Toaster />
        <Sonner />

        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/my-orders" element={<MyOrders />} />
            <Route
              path="/orders/:orderId/track"
              element={
                <Suspense fallback={<AdminFallback />}>
                  <OrderTracking />
                </Suspense>
              }
            />
            <Route path="/preferences" element={<Preferences />} />
            <Route
              path="/payment/status/:paymentId"
              element={
                <Suspense fallback={<AdminFallback />}>
                  <PaymentStatus />
                </Suspense>
              }
            />

            <Route
              path="/admin"
              element={
                <Suspense fallback={<AdminFallback />}>
                  <AdminLayout />
                </Suspense>
              }
            >
              <Route index element={<AdminDashboard />} />
              <Route path="products" element={<AdminProducts />} />
              <Route path="orders" element={<AdminOrders />} />
              <Route path="payments" element={<AdminPayments />} />
              <Route path="inventory" element={<AdminInventory />} />
              <Route path="customers" element={<AdminCustomers />} />
              <Route path="analytics" element={<AdminAnalytics />} />
              <Route path="ai-analyst" element={<AdminAiAnalyst />} />
              <Route path="audit-logs" element={<AdminAuditLogs />} />
              <Route path="settings" element={<AdminSettings />} />
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>

          <Suspense fallback={null}>
            <ChatBot />
          </Suspense>
        </BrowserRouter>
      </CartProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
