# Design System Foundation (Phase 10.0)

## Semantic Color Tokens (`src/index.css` & `tailwind.config.ts`)

| Token | HSL | Purpose |
| :--- | :--- | :--- |
| `--espresso` | `18 46% 12%` | Deep coffee brand foundation |
| `--coffee-brown` | `25 34% 33%` | Secondary warm coffee surface |
| `--caramel` | `27 49% 56%` | Warm highlight / brand accent |
| `--warm-cream` | `37 46% 95%` | High-contrast light text on dark surfaces |
| `--soft-beige` | `33 43% 84%` | Gentle neutral accent |
| `--sage` | `120 11% 43%` | Botanical calm accent |
| `--success` | `142 36% 45%` | Completed / active states |
| `--warning` | `38 82% 56%` | Preparing / demo unpaid / reconciliation |
| `--info` | `205 64% 58%` | Placed / authorized / partial refund |
| `--destructive` | `0 72% 54%` | Failed / cancelled / destructive actions |
| `--chart-1..5` | Warm coffee + sage + slate blue | Accessible chart palette |

## Typography

- **Display / Headings:** `Playfair Display` (serif, `Georgia` fallback).
- **Body / UI:** `Inter` (sans-serif, system fallback).
- **Financial & Metrics:** `.numeric-tabular` (`font-variant-numeric: tabular-nums`).

## Utilities & Shared Primitives

- `.surface-card` — unified card border, surface, radius, and subtle elevation.
- `PageHeading`, `LoadingState`, `EmptyState`, `ErrorState` — `src/components/design-system/FeedbackStates.tsx`.
- `StatusBadge` — unified order, inventory, and Test Mode payment labels.

## Dev-Only Preview

Run `npm run dev -- --port 8081` and open `http://localhost:8081/__design-system`. Excluded from production builds via `import.meta.env.DEV`.
