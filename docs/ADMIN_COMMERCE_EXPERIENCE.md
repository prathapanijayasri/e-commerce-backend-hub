# Admin Commerce Experience (Phase 10.5)

## Transformed Pages
- **Overview (`Dashboard.tsx`):** Uses `PageHeading`, `ErrorState`, `StatCard` with `numeric-tabular`, and semantic `surface-card` sections. Clearly separates Verified Revenue, Demo Order Value (`NOT real revenue`), active/archived catalog counts, and demo low-stock/out-of-stock indicators.
- **Products (`Products.tsx`):** Uses `PageHeading`, `LoadingState`, `ErrorState`, `AdminEmptyState`, semantic form/filter inputs with `focus-visible:ring-2`, duplicate-submit disabling on save/archive/restore, and tabular pricing/stock alignment.
- **Orders (`Orders.tsx`):** Uses `PageHeading`, `LoadingState`, `ErrorState`, separate fulfillment and payment `StatusBadge`s, `expectedStatusVersion` concurrency protection, `Escape`-dismissible `aria-modal="true"` details dialog, and semantic legacy-order protection notice.
- **Inventory (`Inventory.tsx`):** Uses `PageHeading`, `LoadingState`, `ErrorState`, separate Merchant Stock vs Demo Stock columns, tabular quantities, movement history, and pending button state (`Applying…`).
- **Customers (`Customers.tsx`):** Uses `PageHeading`, `LoadingState`, `ErrorState`, privacy-conscious directory columns (never exposes passwords, tokens, AI chats, voice transcripts, or preferences).
- **Payments (`Payments.tsx`):** Uses `PageHeading`, `LoadingState`, `ErrorState`, explicit Test Mode/simulated disclosure (`test (sim)`, `Simulated refunded`, `Test Mode only — Live disabled`), and per-row `reconcilingId` disabled state to prevent duplicate reconcile submissions.
- **Audit Logs (`AuditLogs.tsx`):** Uses `PageHeading`, `LoadingState`, `ErrorState`, append-only view with `entityType` filter options matching `AdminAuditLog.js` enum (`product`, `inventory`, `order`, `security`).
- **Settings (`Settings.tsx`):** Uses `PageHeading`, read-only account summary, full query cleanup on logout (including `payments`), and a truthful **Approved Deployment Scope (Static Policy)** card stating `"Current approved deployment scope: Razorpay disabled"` without implying a live runtime environment-flag query.
