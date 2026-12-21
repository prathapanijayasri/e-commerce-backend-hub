/**
 * Safe, idempotent MongoDB product migration module & CLI script.
 *
 * Usage (from backend/ directory):
 *   node scripts/migrateProducts.js --dry-run
 *   node scripts/migrateProducts.js --demo-stock=50
 *
 * Guarantees:
 * - Never calls deleteMany() or dropDatabase().
 * - Never overwrites existing stock, demoStock, archived status, or custom products.
 * - Detects conflicting identifiers / duplicates before writing.
 * - Supports --dry-run mode with ZERO database writes.
 */

const Product = require("../models/Product");
const { SEED_PRODUCTS, LEGACY_ID_ALIASES } = require("../data/catalog");

async function runProductMigration({
    dryRun = true,
    initialDemoStock = 0,
    initialMerchantStock = 0,
} = {}) {
    const existingDocs = await Product.find({}).lean();

    const summary = {
        dryRun,
        existingCount: existingDocs.length,
        toInsert: [],
        toUpdateMetadata: [],
        alreadyUpToDate: [],
        conflicts: [],
        legacyCustomPreserved: [],
    };

    const byCode = new Map();
    const byName = new Map();
    const seedCodes = new Set(SEED_PRODUCTS.map((p) => p.productCode));

    for (const doc of existingDocs) {
        if (doc.productCode) {
            if (byCode.has(doc.productCode)) {
                summary.conflicts.push(`Duplicate productCode found in DB: ${doc.productCode}`);
            } else {
                byCode.set(doc.productCode, doc);
            }
        } else {
            const lowerName = String(doc.name || "").trim().toLowerCase();
            if (lowerName) {
                byName.set(lowerName, doc);
            }
            summary.legacyCustomPreserved.push({
                _id: doc._id.toString(),
                name: doc.name,
                note: "Legacy record without productCode preserved untouched",
            });
        }

        // Flag legacy alias IDs if they exist as separate records
        if (doc.productCode && Object.prototype.hasOwnProperty.call(LEGACY_ID_ALIASES, doc.productCode)) {
            summary.conflicts.push(
                `Legacy alias productCode found: "${doc.productCode}" (canonical is "${LEGACY_ID_ALIASES[doc.productCode]}")`
            );
        }

        if (doc.productCode && !seedCodes.has(doc.productCode)) {
            summary.legacyCustomPreserved.push({
                _id: doc._id.toString(),
                productCode: doc.productCode,
                name: doc.name,
                note: "Custom product preserved untouched",
            });
        }
    }

    for (const seed of SEED_PRODUCTS) {
        const existingByCode = byCode.get(seed.productCode);

        if (existingByCode) {
            // Only fill missing metadata without overwriting existing stock, demoStock, or status
            const updates = {};
            if (!existingByCode.image) updates.image = seed.image;
            if (!existingByCode.category) updates.category = seed.category;
            if (existingByCode.priceInMinorUnits === undefined) updates.priceInMinorUnits = seed.priceInMinorUnits;
            if (!existingByCode.temperature || existingByCode.temperature === "unknown") {
                updates.temperature = seed.temperature;
            }
            if (!existingByCode.caffeineLevel || existingByCode.caffeineLevel === "unknown") {
                updates.caffeineLevel = seed.caffeineLevel;
            }
            if (!Array.isArray(existingByCode.flavorProfile) || existingByCode.flavorProfile.length === 0) {
                updates.flavorProfile = seed.flavorProfile;
            }

            if (Object.keys(updates).length > 0) {
                summary.toUpdateMetadata.push({
                    productCode: seed.productCode,
                    fields: Object.keys(updates),
                });
                if (!dryRun) {
                    await Product.updateOne({ _id: existingByCode._id }, { $set: updates });
                }
            } else {
                summary.alreadyUpToDate.push(seed.productCode);
            }
            continue;
        }

        // Check if an existing legacy doc has the same name without productCode
        const matchByName = byName.get(seed.name.toLowerCase());
        if (matchByName) {
            summary.conflicts.push(
                `Existing product "${matchByName.name}" (${matchByName._id}) matches seed "${seed.productCode}" by name without productCode. Manual review recommended.`
            );
            continue;
        }

        summary.toInsert.push({
            productCode: seed.productCode,
            name: seed.name,
            priceINR: seed.priceInMinorUnits / 100,
            initialStock: initialMerchantStock,
            initialDemoStock,
        });

        if (!dryRun) {
            await Product.updateOne(
                { productCode: seed.productCode },
                {
                    $setOnInsert: {
                        productCode: seed.productCode,
                        name: seed.name,
                        description: seed.description,
                        category: seed.category,
                        priceInMinorUnits: seed.priceInMinorUnits,
                        currency: seed.currency,
                        image: seed.image,
                        stock: initialMerchantStock,
                        demoStock: initialDemoStock,
                        lowStockThreshold: 5,
                        isAvailable: initialMerchantStock > 0 || initialDemoStock > 0,
                        status: "active",
                        ingredients: seed.ingredients,
                        allergens: seed.allergens,
                        dietary: seed.dietary,
                        temperature: seed.temperature,
                        flavorProfile: seed.flavorProfile,
                        caffeineLevel: seed.caffeineLevel,
                    },
                },
                { upsert: true }
            );
        }
    }

    return summary;
}

function parseCliArgs(argv) {
    const args = {
        dryRun: argv.includes("--dry-run"),
        initialDemoStock: 0,
        initialMerchantStock: 0,
    };

    for (const arg of argv) {
        if (arg.startsWith("--demo-stock=")) {
            const val = Number.parseInt(arg.split("=")[1], 10);
            if (!Number.isNaN(val) && val >= 0) args.initialDemoStock = val;
        }
        if (arg.startsWith("--stock=")) {
            const val = Number.parseInt(arg.split("=")[1], 10);
            if (!Number.isNaN(val) && val >= 0) args.initialMerchantStock = val;
        }
    }

    return args;
}

async function cli() {
    require("dotenv").config();
    const { connectDB, disconnectDB } = require("../config/db");
    const args = parseCliArgs(process.argv.slice(2));

    await connectDB(process.env.MONGO_URI);
    const summary = await runProductMigration(args);
    console.log(JSON.stringify(summary, null, 2));
    await disconnectDB();
}

if (require.main === module) {
    cli().catch(async (err) => {
        console.error("Migration failed:", err.message);
        const { disconnectDB } = require("../config/db");
        await disconnectDB();
        process.exit(1);
    });
}

module.exports = {
    runProductMigration,
    parseCliArgs,
};
