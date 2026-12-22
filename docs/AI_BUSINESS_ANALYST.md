# Phase 9 — AI Business Analytics & Admin Assistant

An admin-only, strictly **read-only** Agentic AI Business Analyst built on `@google/genai` and server-authored MongoDB aggregations. Phase 8 (Razorpay online payments) was **skipped**; existing demo checkout (`demo_unpaid`) is preserved unchanged.

## Capabilities
- Natural-language business Q&A grounded in 12 read-only MongoDB analytics tools
- Demo order value strictly separated from verified paid revenue (`₹0` without live payments)
- Profit requests explicitly return `"Profit cannot be calculated because cost-of-goods data is unavailable."`
- Interactive Recharts visualizations (`line`, `bar`, `grouped_bar`, `pie`)
- Formula-safe CSV exports for 8 report types
- Deterministic fallback summaries when Gemini is unavailable, rate-limited, or times out
