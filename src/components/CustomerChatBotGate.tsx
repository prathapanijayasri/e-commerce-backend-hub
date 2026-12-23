import { lazy, Suspense } from "react";
import { useLocation } from "react-router-dom";

const ChatBot = lazy(() => import("@/components/ChatBot"));

/**
 * Mounts the customer-facing floating AI Barista ONLY on non-admin routes.
 * Entering /admin or any nested /admin/* route unmounts ChatBot cleanly so it
 * never overlaps admin table actions and stops any active panel/speech state.
 */
const CustomerChatBotGate = () => {
  const { pathname } = useLocation();
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  if (isAdminRoute) return null;
  return (
    <Suspense fallback={null}>
      <ChatBot />
    </Suspense>
  );
};

export default CustomerChatBotGate;
