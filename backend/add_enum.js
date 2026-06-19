require('dotenv').config();
const db = require('./src/db/pool');

async function fixEnum() {
    try {
        console.log("Adding read_only to account_status...");
        await db.query(`
          DO $$ BEGIN
            ALTER TYPE account_status ADD VALUE IF NOT EXISTS 'read_only';
          EXCEPTION WHEN duplicate_object THEN NULL;
          END $$;
        `);
        console.log("Enum fixed successfully.");
    } catch (e) {
        console.error("Migration Error:", e);
    } finally {
        process.exit();
    }
}
fixEnum();
