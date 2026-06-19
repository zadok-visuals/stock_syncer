require('dotenv').config();
const db = require('./src/db/pool');

async function migrate() {
    try {
        console.log("Migrating expired suspended tenants to read_only...");
        const res = await db.query(`
          UPDATE tenants
          SET subscription_status = 'read_only'
          WHERE subscription_status = 'suspended'
          AND (last_payment_date IS NULL OR license_expires_at < NOW());
        `);
        console.log(`Migrated ${res.rowCount} tenants.`);
    } catch (e) {
        console.error("Migration Error:", e);
    } finally {
        process.exit();
    }
}
migrate();
