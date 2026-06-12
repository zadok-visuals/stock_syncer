require('dotenv').config();
const db = require('./src/db/pool');

async function migrate() {
    try {
        console.log("Starting DB Migration...");

        // Add 'status' and 'created_at' and 'subscription_tier' to vendors
        await db.query(`
            ALTER TABLE vendors 
            ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'active',
            ADD COLUMN IF NOT EXISTS subscription_tier VARCHAR(50) DEFAULT 'starter',
            ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
        `);
        console.log("Updated 'vendors' table.");

        // Add 'status' to vendor_tenants
        await db.query(`
            ALTER TABLE vendor_tenants 
            ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'active';
        `);
        console.log("Updated 'vendor_tenants' table.");

        // Add 'last_login' to users
        await db.query(`
            ALTER TABLE users 
            ADD COLUMN IF NOT EXISTS last_login TIMESTAMP;
        `);
        console.log("Updated 'users' table.");

        console.log("Migration completed successfully.");
    } catch (e) {
        console.error("Migration Error:", e);
    } finally {
        process.exit();
    }
}

migrate();
