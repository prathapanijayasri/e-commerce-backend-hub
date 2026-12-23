import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { CartProvider } from "@/context/CartContext";
import CustomerChatBotGate from "@/components/CustomerChatBotGate";

import Index from "./pages/Index";
import NotFound from "./pages/NotFound";

// Lazy-load secondary customer routes so storefront initial load stays ultra-lean
const Auth = lazy(() => import("./pages/Auth"));
const Checkout = lazy(() => import("./pages/Checkout"));
const MyOrders = lazy(() => import("./pages/MyOrders"));
const Preferences = lazy(() => import("./pages/Preferences"));
const OrderTracking = lazy(() => import("./pages/OrderTracking"));
const PaymentStatus = lazy(() => import("./pages/PaymentStatus"));
const DesignSystemPreview = import.meta.env.DEV
  ? lazy(() => import("./pages/dev/DesignSystemPreview"))
  : null;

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
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-primary focus:text-primary-foreground focus:text-sm focus:font-semibold focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring"
          >
            Skip to main content
          </a>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route
              path="/auth"
              element={
                <Suspense fallback={<AdminFallback />}>
                  <Auth />
                </Suspense>
              }
            />
            <Route
              path="/checkout"
              element={
                <Suspense fallback={<AdminFallback />}>
                  <Checkout />
                </Suspense>
              }
            />
            <Route
              path="/my-orders"
              element={
                <Suspense fallback={<AdminFallback />}>
                  <MyOrders />
                </Suspense>
              }
            />
            <Route
              path="/orders/:orderId/track"
              element={
                <Suspense fallback={<AdminFallback />}>
                  <OrderTracking />
                </Suspense>
              }
            />
            <Route
              path="/preferences"
              element={
                <Suspense fallback={<AdminFallback />}>
                  <Preferences />
                </Suspense>
              }
            />
            {import.meta.env.DEV && DesignSystemPreview && (
              <Route
                path="/__design-system"
                element={
                  <Suspense fallback={<AdminFallback />}>
                    <DesignSystemPreview />
                  </Suspense>
                }
              />
            )}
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

          <CustomerChatBotGate />
        </BrowserRouter>
      </CartProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
