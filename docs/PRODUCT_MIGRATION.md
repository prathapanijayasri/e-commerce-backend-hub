# Product Migration & Seeding Guide (`docs/PRODUCT_MIGRATION.md`)

## Overview

`backend/scripts/migrateProducts.js` and `backend/scripts/seedProducts.js` migrate the 12 canonical Sip & Soothe menu items from `backend/data/catalog.js` into MongoDB safely and idempotently.

### Safety Guarantees
- **Never calls** `deleteMany()` or `dropDatabase()`.
- **Dry-run mode** (`--dry-run`) performs **zero** database writes and reports exactly what would happen.
- **Preserves existing stock & status:** Uses `$setOnInsert` so rerunning the script never resets `stock`, `demoStock`, or archived products.
- **Preserves custom & legacy records:** Existing products not in the 12-item seed list are left untouched.
- **Detects conflicts:** Reports duplicate `productCode` entries, legacy alias IDs (`drip`, `matcha`, `chai`), or name collisions before writing.

---

## Legacy Identifier Resolution

| Legacy Alias | Canonical `productCode` |
| :--- | :--- |
| `drip` | `drip-coffee` |
| `matcha` | `iced-matcha` |
| `chai` | `chai-latte` |

Both runtime lookups (`productService.js`) and order/cart endpoints resolve legacy aliases cleanly.

---

## Commands (run from `backend/`)

### 1. Dry Run (Recommended First Step — Zero Writes)
```bash
npm run migrate:products -- --dry-run
# or
npm run seed:products -- --dry-run
```

### 2. Run Migration With Explicit Demo Stock (After Backup & Approval)
```bash
npm run migrate:products -- --demo-stock=50
```
*(Sets `demoStock: 50` only on **newly inserted** products; `stock` defaults to `0` unless `--stock=<N>` is explicitly passed.)*

---

## Backup & Rollback Instructions

### Before Running Live Migration
Export a snapshot of your existing MongoDB Atlas `products` collection:
```bash
mongodump --uri="$MONGO_URI" --collection=products --out=./backup-before-phase2
```

### Rollback (If Needed)
Restore the snapshot from your backup directory:
```bash
mongorestore --uri="$MONGO_URI" --collection=products --drop ./backup-before-phase2/<db-name>/products.bson
```
*(Run rollback only after confirming the backup directory and target database name.)*
