# Analyst Security & Privacy

- **RBAC:** DB-backed `requireAdmin` on every endpoint + role recheck inside `executeAnalystTool()`.
- **No arbitrary queries:** Strict Zod `.strict()` schemas; `$where`, `$function`, `$out`, `$merge`, and dotted paths rejected.
- **Prompt injection defense:** Deterministic safety classifier + read-only tool allowlist + untrusted-data prompt framing.
- **Zero PII to Gemini:** `scrubSensitiveFields()` strips `email`, `phone`, `password`, `address`, `jwt`, `token`, `secret`, etc.
- **Complementary Small-Group Suppression:** Whenever total unique customers is `< 3` (and `> 0`) OR any non-zero segment in a customer partition (`new/returning` or frequency segments) is `< 3`, the **entire partition** is masked as `"suppressed_small_group"` and derived percentages are set to `null`. The same policy applies to API responses, charts, CSV exports, and deterministic fallback summaries.
- **Fixed Non-Overlapping Calendar Period Restriction:** Customer-sensitive aggregate metrics (`getCustomerInsights`, `getCustomerRetention`, `getBusinessOverview.uniqueOrderingCustomers`, `compareBusinessPeriods.uniqueOrderingCustomers`, and `customer_insights` CSV export) are disclosed **only** for fixed, completed, non-overlapping calendar periods (`previous_week` or `previous_month`). Rolling, partial, and arbitrary `custom` ranges return `"unavailable_overlapping_range"` (never `0`).
- **Residual Privacy Limitation:** These controls reduce differencing risk across API, charts, CSV exports, Gemini tool payloads, and deterministic fallbacks, but do **not** constitute a formal differential privacy guarantee.
- **CSV formula injection protection:** Leading `=`, `+`, `-`, `@`, `\t`, `\r` cells are prefixed with `'` and RFC 4180 escaped.
- **Grounded numbers:** Numeric cards come strictly from tool outputs; ungrounded numeric claims in prose trigger deterministic summary fallback.

## Phase 8 Payment Tool Isolation

- Customer AI Barista and Admin AI Analyst tools cannot initiate payments, refunds, or credential changes.
- Test Mode payment value is never labeled or returned as real verified revenue.
