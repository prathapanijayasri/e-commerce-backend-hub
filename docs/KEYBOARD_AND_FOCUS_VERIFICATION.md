# Keyboard & Focus Verification (Phase 10.6)

## Implemented & Verified
- **Skip-to-main-content link** (`src/App.tsx`): hidden visually (`sr-only`), visible on keyboard focus (`focus:not-sr-only focus:fixed`), jumps to `#main-content` (`tabIndex={-1}`) across **every** route: `Index.tsx`, `Auth.tsx`, `Checkout.tsx`, `MyOrders.tsx`, `OrderTracking.tsx`, `PaymentStatus.tsx`, `Preferences.tsx`, `NotFound.tsx`, and `AdminLayout.tsx`.
- **Voice unmount cleanup**: verified `useSpeechSynthesis.ts` cancels active speech synthesis in its unmount cleanup `useEffect`.
- **Global focus indicator** (`src/index.css`): `:focus-visible { outline: 2px solid hsl(var(--ring)); outline-offset: 2px; }`.
- **Mobile Admin Drawer** (`src/layouts/AdminLayout.tsx`): verified by automated test (`phase10_5AdminDashboard.test.tsx`) for `aria-expanded`, `Escape` dismissal, and focus restoration to toggle button.
- **AI Barista Gate** (`src/components/CustomerChatBotGate.tsx`): verified by automated tests (`phase10_6AccessibilityResponsive.test.tsx`) — unmounts cleanly on `/admin` and all `/admin/*` routes, restores on storefront.
- **Order Details Dialog** (`src/pages/admin/Orders.tsx`): `role="dialog"`, `aria-modal="true"`, `Escape` dismissal.
- **Not Tested Manually:** Full macOS VoiceOver walkthrough and live browser focus-trap check across every dialog (`ProductDetailsDialog`, `Checkout`, `Orders`).
