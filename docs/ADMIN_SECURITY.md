# Admin Security & Privacy (`docs/ADMIN_SECURITY.md`)

- **Authorization:** Every `/api/admin/*` route validates the Bearer JWT and queries the user's current `role` in MongoDB. Unauthenticated requests return `401`; non-admin users return `403` and log a sanitized `[SECURITY]` warning.
- **No privilege escalation:** Public registration always assigns `role: "customer"`. No role-editing UI or API exists in the admin portal.
- **Cache isolation:** Backend sets `Cache-Control: private, no-store`. Frontend React Query keys use non-secret `sip_and_soothe_user_id` (never JWT fragments) and clear/cancel `["admin"]` queries on logout.
- **Customer privacy:** `/api/admin/customers` strictly excludes passwords, password hashes, tokens, AI chats, voice transcripts, and `CustomerPreference` profiles.
- **Audit logging:** All product, inventory, and order mutations record sanitized append-only `AdminAuditLog` entries (no edit/delete endpoints). Note: application-level append-only, not cryptographically tamper-proof.
- **AI tool isolation:** Customer-facing AI Barista remains strictly limited to its 11 customer-scoped tools.
