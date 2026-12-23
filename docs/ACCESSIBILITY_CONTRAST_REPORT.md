# Accessibility Contrast Report (Phase 10.6)

Calculated using exact WCAG relative luminance formula from HSL semantic tokens in `src/index.css` (normal text target: **4.5:1**).

| Combination | Foreground | Background | Before | After | Status |
|---|---|---|---|---|---|
| `foreground` on `background` | `38 45% 93%` | `20 35% 9%` | 15.77:1 | 15.77:1 | PASS |
| `foreground` on `card` | `38 45% 93%` | `22 28% 13%` | 14.09:1 | 14.09:1 | PASS |
| `muted-foreground` on `background` | `35 20% 68%` | `20 35% 9%` | 8.47:1 | 8.47:1 | PASS |
| `muted-foreground` on `card` | `35 20% 68%` | `22 28% 13%` | 7.57:1 | 7.57:1 | PASS |
| `muted-foreground` on `espresso` | `35 20% 68%` | `18 46% 12%` | 7.87:1 | 7.87:1 | PASS |
| `muted-foreground` on `secondary` | `35 20% 68%` | `26 22% 20%` | 5.87:1 | 5.87:1 | PASS |
| `primary` on `card` | `34 52% 56%` | `22 28% 13%` | 6.14:1 | 6.14:1 | PASS |
| `primary-foreground` on `primary` | `18 46% 10%` | `34 52% 56%` | 6.73:1 | 6.73:1 | PASS |
| `warning` on `card` | `38 82% 56%` | `22 28% 13%` | 7.75:1 | 7.75:1 | PASS |
| `info` on `info/15` + `card` (Placed/Confirmed badge) | `205 64% 58%` → `205 70% 64%` | composited | **4.48:1** (FAIL) | **5.15:1** | **FIXED / PASS** |
| `input` border on `card` [non-text 3:1] | `26 18% 23%` → `30 18% 46%` | `22 28% 13%` | **1.45:1** (FAIL) | **3.69:1** | **FIXED / PASS** |
| `input` border on `background` [non-text 3:1] | `26 18% 23%` → `30 18% 46%` | `20 35% 9%` | — | **4.13:1** | **FIXED / PASS** |
| `ring` focus indicator on `card` [non-text 3:1] | `34 52% 56%` | `22 28% 13%` | 6.14:1 | 6.14:1 | PASS |
| `ring` focus indicator on `bg` [non-text 3:1] | `34 52% 56%` | `20 35% 9%` | 6.87:1 | 6.87:1 | PASS |
| `warning` on `warning/15` + `card` | `38 82% 56%` | composited | 5.74:1 | 5.74:1 | PASS |
| `soft-beige` on `secondary` (Legacy badge) | `33 43% 84%` | `26 22% 20%` | 8.93:1 | 8.93:1 | PASS |
| `info` on `card` | `205 64% 58%` → `205 70% 64%` | `22 28% 13%` | 5.60:1 | >5.60:1 | PASS |
| **`success` on `success/15` + `card` (Active badge)** | `142 36% 45%` → `142 48% 60%` | composited | **3.92:1** (FAIL) | **5.95:1** | **FIXED / PASS** |
| **`success-foreground` on `success`** | `142 45% 10%` | `142 48% 60%` | — | **8.04:1** | PASS |
| **`destructive` on `destructive/15` + `card` (Archive btn)** | `0 72% 54%` → `0 82% 72%` | composited | **3.11:1** (FAIL) | **4.77:1** | **FIXED / PASS** |
| **`destructive` on `card`** | `0 72% 54%` → `0 82% 72%` | `22 28% 13%` | **3.58:1** (FAIL) | **6.14:1** | **FIXED / PASS** |
| **`destructive` on `espresso` (Sidebar Logout)** | `0 82% 72%` | `18 46% 12%` | — | **6.38:1** | PASS |
| **`destructive-foreground` on `destructive`** | `0 45% 10%` | `0 82% 72%` | — | **6.98:1** | PASS |
