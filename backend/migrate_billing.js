require('dotenv').config();
const db = require('./src/db/pool');

async function migrate() {
    try {
        console.log("Migrating tenants...");
        await db.query(`
            ALTER TABLE tenants 
            ADD COLUMN IF NOT EXISTS pending_billing_cycle VARCHAR(10),
            ADD COLUMN IF NOT EXISTS flw_card_token TEXT,
            ADD COLUMN IF NOT EXISTS auto_renew_enabled BOOLEAN DEFAULT FALSE,
            ADD COLUMN IF NOT EXISTS card_last_four VARCHAR(4),
            ADD COLUMN IF NOT EXISTS card_expiry VARCHAR(10),
            ADD COLUMN IF NOT EXISTS last_auto_renew_status VARCHAR(20);
        `);

        console.log("Migrating vendors...");
        await db.query(`
            ALTER TABLE vendors 
            ADD COLUMN IF NOT EXISTS pending_billing_cycle VARCHAR(10),
            ADD COLUMN IF NOT EXISTS flw_card_token TEXT,
            ADD COLUMN IF NOT EXISTS auto_renew_enabled BOOLEAN DEFAULT FALSE,
            ADD COLUMN IF NOT EXISTS card_last_four VARCHAR(4),
            ADD COLUMN IF NOT EXISTS card_expiry VARCHAR(10),
            ADD COLUMN IF NOT EXISTS last_auto_renew_status VARCHAR(20);
        `);
        
        console.log("Migration complete.");
    } catch (e) {
        console.error("Migration error:", e);
    } finally {
        process.exit();
    }
}
migrate();
