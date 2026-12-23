# Sip & Soothe 2.0 — System Architecture Diagrams

All diagrams below use GitHub-compatible Mermaid syntax and reflect the actual repository (`main` @ `fed1405`). Logical layers run inside a single React SPA and Express 5 backend (`api/index.js` on Vercel serverless / `backend/server.js` locally) — **not** separate microservices.

---

## 1. Overall System Architecture

```mermaid
flowchart TB
  subgraph Client["Presentation & Frontend Layer (React 18 + TypeScript + Vite)"]
    UI["Customer Storefront, Auth, Cart, Checkout, Orders, Tracking, Preferences"]
    AIUI["AI Barista & Voice Assistant (CustomerChatBotGate — excluded on /admin/*)"]
    ADMINUI["Admin Portal (10 Lazy Pages) & AI Business Analyst"]
    STATE["React Router · TanStack Query · CartContext · Tailwind CSS"]
  end

  subgraph Edge["Vercel Hosting & Same-Origin Routing (vercel.json)"]
    STATIC["Static SPA Bundle (dist/)"]
    API["Serverless Express 5 Entry (api/index.js)"]
  end

  subgraph Backend["Backend Application Layer (backend/app.js)"]
    MW["Helmet · CORS · Rate Limit · Zod Validation · JWT & DB-Backed RBAC"]
    SVC["Product · Cart · Order · Inventory · Recommendation · Analytics · Payment Services"]
    BARISTA["Customer AI Barista (11 Tools)"]
    ANALYST["Admin AI Business Analyst (12 Read-Only Tools)"]
    RT["Order Tracking Service (+ Socket.IO for persistent hosts)"]
  end

  subgraph External["Data & External Services"]
    MONGO[("MongoDB Atlas (12 Mongoose Models)")]
    GEMINI["Google Gemini (@google/genai fallback chain)"]
    RZP["Razorpay SDK (DISABLED in production — mock-verified only)"]
  end

  UI & AIUI & ADMINUI --> STATE
  STATE -->|"HTTPS /api/* (same-origin)"| API
  STATIC -.->|"Serves SPA"| Client
  API --> MW --> SVC
  MW --> BARISTA & ANALYST & RT
  SVC --> MONGO
  BARISTA --> SVC
  ANALYST --> SVC
  BARISTA & ANALYST --> GEMINI
  SVC -.->|"Disabled in prod"| RZP
```

- **Sources:** `src/App.tsx`, `vercel.json`, `api/index.js`, `backend/app.js`, `backend/config/env.js`.

---

## 2. Database Entity Relationship Diagram (`12` Mongoose Models)

MongoDB references are application-managed `ObjectId` links (not relational foreign keys). Legacy orders may omit optional fields.

```mermaid
erDiagram
  USER ||--o{ ORDER : places
  USER ||--o| CART : owns
  USER ||--o| CUSTOMER_PREFERENCE : configures
  USER ||--o{ AGENT_CONFIRMATION : approves
  USER ||--o{ AGENT_MUTATION_RECEIPT : triggers
  USER ||--o{ ADMIN_AUDIT_LOG : performs
  USER ||--o{ PAYMENT : initiates
  PRODUCT ||--o{ INVENTORY_MOVEMENT : tracks
  PRODUCT ||--o{ INVENTORY_RESERVATION : reserves
  ORDER ||--o| PAYMENT : links
  PAYMENT ||--o{ PAYMENT_EVENT : logs

  USER {
    ObjectId _id PK
    string name
    string email UK
    string password
    string role
  }
  PRODUCT {
    ObjectId _id PK
    string productCode UK
    string name
    int priceInMinorUnits
    int stock
    int demoStock
    string status
  }
  CART {
    ObjectId _id PK
    ObjectId userId UK
    array items
  }
  ORDER {
    ObjectId _id PK
    string orderNumber UK
    ObjectId userId
    string idempotencyKey UK
    array items
    int totalInMinorUnits
    string paymentStatus
    string status
    int statusVersion
    date restockedAt
  }
  CUSTOMER_PREFERENCE {
    ObjectId _id PK
    ObjectId userId UK
    boolean orderHistoryConsent
    boolean personalizationEnabled
  }
  AGENT_CONFIRMATION {
    ObjectId _id PK
    ObjectId userId
    string toolName
    string proposalId
    string status
    date expiresAt
  }
  AGENT_MUTATION_RECEIPT {
    ObjectId _id PK
    ObjectId userId
    string idempotencyKey UK
    string toolName
  }
  ADMIN_AUDIT_LOG {
    ObjectId _id PK
    ObjectId administratorId
    string action
    string entityType
    string entityId
  }
  INVENTORY_MOVEMENT {
    ObjectId _id PK
    string productCode
    string inventoryPool
    int quantityChange
    int previousStock
    int newStock
  }
  INVENTORY_RESERVATION {
    ObjectId _id PK
    ObjectId paymentId
    string productCode
    int quantity
    string status
    date expiresAt
  }
  PAYMENT {
    ObjectId _id PK
    ObjectId userId
    ObjectId orderId
    string providerOrderId
    int amountInMinorUnits
    int refundedAmountInMinorUnits
    string status
    string refundStatus
  }
  PAYMENT_EVENT {
    ObjectId _id PK
    string eventId UK
    ObjectId paymentId
    string type
  }
```

- **Sources:** `backend/models/*.js` (`12` schemas). Embedded `items` arrays live inside `Cart` and `Order` documents.

---

## 3. Checkout & Payment Architecture

```mermaid
flowchart LR
  subgraph Demo["Path A — Production Demo Checkout (LIVE)"]
    D1["Authenticated Customer"] --> D2["Server Cart & Price Check (paise)"]
    D2 --> D3["MongoDB Transaction: Create Order (demo_unpaid)"]
    D3 --> D4["Deduct demoStock & Clear Purchased Items"]
    D4 --> D5["Order History & REST Tracking"]
  end

  subgraph Razorpay["Path B — Razorpay-Ready (DISABLED in Prod / Mock-Verified)"]
    R1["Create Payment Intent & TTL Reservation"] --> R2["Hosted Checkout Boundary (mocked locally)"]
    R2 --> R3["HMAC Signature & Provider Status Verify"]
    R3 --> R4["Atomic Finalization (test_paid) & Consume Reservation"]
    R4 --> R5["Webhook Deduplication · Reconcile · Partial/Full Refunds"]
  end
```

- **Financial Separation:** `demo_unpaid` orders, `test_paid` / `test_refunded` simulated payments, and verified real paid revenue (`₹0`) are accounted for separately.
- **Availability:** Actual Razorpay payments are **disabled** in production; live Test Mode & real provider webhooks are **deferred**.
- **Sources:** `backend/routes/orderRoutes.js`, `backend/routes/paymentRoutes.js`, `backend/services/payments/`.

---

## 4. Order Tracking & Fulfillment Lifecycle

```mermaid
stateDiagram-v2
  [*] --> placed
  placed --> confirmed
  placed --> preparing
  placed --> cancelled
  confirmed --> preparing
  confirmed --> cancelled
  preparing --> ready_for_pickup
  preparing --> completed
  preparing --> cancelled
  ready_for_pickup --> completed
  ready_for_pickup --> cancelled
  completed --> [*]
  cancelled --> [*]
```

- **Safeguards:** Server-validated transitions, monotonic `statusVersion` (`expectedStatusVersion` concurrency guard), once-only cancellation restocking (`restockedAt`), and protected read-only legacy orders.
- **Transport:** Persistent hosts support Socket.IO room-authorized events; **Vercel production uses REST polling fallback** (persistent production WebSockets are deferred).
- **Sources:** `backend/services/admin/orderManagementService.js`, `backend/realtime/`, `src/components/orders/OrderTrackingTimeline.tsx`.

---

## 5. CI/CD & Deployment Architecture

```mermaid
flowchart LR
  DEV["Local Dev (Vite 127.0.0.1:8080 · MongoMemoryReplSet)"] --> GIT["GitHub Repository (main)"]
  GIT --> CI["GitHub Actions (.github/workflows/ci.yml)"]
  CI --> Q["quality: Tests (204) · Lint · tsc · Prod Build · dist Check ✅"]
  CI --> S["secret-scan: Gitleaks Redacted History ✅"]
  CI --> A["dependency-audit: npm audit (real exit codes) ❌ residual advisories"]
  GIT -->|"Separate Git integration"| VERCEL["Vercel (Node.js 22)"]
  VERCEL --> SPA["Static Frontend (dist/)"]
  VERCEL --> FN["Serverless API (/api/index.js)"]
  FN --> ATLAS[("MongoDB Atlas")]
  FN --> GEMINI["Google Gemini API"]
```

- **Note:** GitHub Actions does **not** automatically gate Vercel deployments unless enforced in external branch/deployment settings.
- **Sources:** `.github/workflows/ci.yml`, `vercel.json`, `api/index.js`, `vite.config.ts`.
