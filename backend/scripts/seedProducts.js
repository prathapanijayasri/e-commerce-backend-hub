/**
 * Safe idempotent product seed script.
 * Delegates to migrateProducts.js so inventory is NEVER reset on reruns.
 *
 * Usage (from backend/ directory):
 *   npm run seed:products -- --dry-run
 *   npm run seed:products -- --demo-stock=50
 */

require("dotenv").config();
const { connectDB, disconnectDB } = require("../config/db");
const { runProductMigration, parseCliArgs } = require("./migrateProducts");

async function main() {
    const args = parseCliArgs(process.argv.slice(2));

    await connectDB(process.env.MONGO_URI);
    const summary = await runProductMigration(args);

    console.log(
        summary.dryRun
            ? "=== SEED DRY RUN (no changes written) ==="
            : "=== SEED COMPLETE ==="
    );
    console.log(JSON.stringify(summary, null, 2));

    await disconnectDB();
}

main().catch(async (err) => {
    console.error("Seed failed:", err.message);
    await disconnectDB();
    process.exit(1);
});
