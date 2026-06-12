require('dotenv').config();
const db = require('./src/db/pool');

async function fixEnum() {
    try {
        console.log("Fixing enum...");
        await db.query(`ALTER TYPE account_status ADD VALUE IF NOT EXISTS 'pending_invite';`);
        await db.query(`ALTER TYPE account_status ADD VALUE IF NOT EXISTS 'invited';`);
        console.log("Enum fixed successfully.");
    } catch (e) {
        console.error("Migration Error:", e);
    } finally {
        process.exit();
    }
}
fixEnum();
