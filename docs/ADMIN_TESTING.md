# Admin Testing (`docs/ADMIN_TESTING.md`)

## Automated Tests
- **Backend (`backend/tests/phase6_admin.test.js`):** Isolated `MongoMemoryReplSet` with synthetic customer & admin users. Tests 401/403/200 RBAC, self-promotion rejection, product CRUD & soft archival, negative stock rejection, idempotent pool-isolated inventory adjustments, order state machine & single-restock cancellation, demo revenue exclusion, customer field sanitization, audit log creation, and 11-tool AI isolation.
- **Frontend (`src/test/phase6Admin.test.tsx`):** Tests unauthenticated redirect to `/auth`, non-admin `403` Access Denied view, and dashboard rendering with demo vs. verified revenue separation.

## Commands
```bash
npm run lint
npx tsc -p tsconfig.app.json --noEmit
npm test
npm --prefix backend test
npm run build
```
