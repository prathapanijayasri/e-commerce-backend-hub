# Accessibility Guidelines (WCAG 2.2 AA Target)

- **Contrast:** `--muted-foreground` tuned to `35 20% 68%` against dark espresso surfaces; never rely on color alone (always pair status color with text label).
- **Keyboard Focus:** Global `:focus-visible` ring (`2px solid hsl(var(--ring))`, `2px` offset) ensures clear keyboard navigation.
- **Semantics & ARIA:** Use `role="status"` / `aria-live="polite"` for loading/sync states, `role="alert"` for errors, proper heading hierarchy, and explicit labels on inputs/icon buttons.
- **Motion:** Global `@media (prefers-reduced-motion: reduce)` disables non-essential animations and smooth scrolling.
- **Viewport:** Explicit `<meta name="viewport" content="width=device-width, initial-scale=1.0" />` prevents mobile zoom/layout defects.
- **Note:** Automated tests verify key ARIA roles and interactions; full third-party WCAG certification has not been performed.
