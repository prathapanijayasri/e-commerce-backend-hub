# Analyst API Reference

All endpoints are mounted under `/api/admin` and enforce `verifyToken`, DB-backed `requireAdmin`, and `Cache-Control: private, no-store`.

- `GET /api/admin/analyst/capabilities` — approved tool list, limits, and metric definitions
- `POST /api/admin/analyst/chat` — bounded analyst Q&A returning `{ answer, summary, dateRange, metrics, charts, recommendations, evidence, limitations, fallbackUsed, generatedAt }`
- `GET /api/admin/analytics/report` — deterministic multi-section analytics report JSON
- `GET /api/admin/analytics/export?reportType=...&preset=...` — formula-safe CSV download (`Content-Type: text/csv`, `X-Content-Type-Options: nosniff`)
