/**
 * Authorized CLI maintenance script to promote an existing user to "admin".
 *
 * Usage (run from backend/ directory with valid MONGO_URI in .env):
 *   node scripts/promoteAdmin.js user@example.com
 *
 * Security notes:
 * - Never exposes admin promotion over HTTP.
 * - Never hardcodes credentials.
 * - Only updates users who already exist in the database.
 */

require("dotenv").config();
const { connectDB, disconnectDB } = require("../config/db");
const User = require("../models/User");

async function main() {
    const rawEmail = process.argv[2];
    if (!rawEmail) {
        console.error("Usage: node scripts/promoteAdmin.js <existing-user-email>");
        process.exit(1);
    }

    const email = rawEmail.trim().toLowerCase();

    await connectDB(process.env.MONGO_URI);

    const user = await User.findOneAndUpdate(
        { email },
        { $set: { role: "admin" } },
        { new: true, projection: "_id name email role" }
    );

    if (!user) {
        console.error(`No user found with email: ${email}`);
        await disconnectDB();
        process.exit(1);
    }

    console.log(`✅ User promoted to admin: ${user.email} (role: ${user.role})`);
    await disconnectDB();
}

main().catch(async (err) => {
    console.error("❌ Failed to promote user:", err.message);
    await disconnectDB();
    process.exit(1);
});
