require('dotenv').config();
const db = require('./src/db/pool');
const { licenseExpiryCheck } = require('./src/jobs/cron');

async function testFlow() {
    try {
        console.log("Setting a test supermarket to expired trial...");
        // Get one tenant that's not suspended
        const res = await db.query(`SELECT tenant_id FROM tenants LIMIT 1`);
        if (res.rows.length === 0) {
            console.log("No tenants found.");
            return;
        }
        const tId = res.rows[0].tenant_id;
        
        await db.query(`
            UPDATE tenants 
            SET subscription_status = 'trial', 
                trial_ends_at = NOW() - INTERVAL '1 day',
                last_payment_date = NULL
            WHERE tenant_id = $1
        `, [tId]);
        
        console.log("Running cron...");
        await licenseExpiryCheck();
        
        const check = await db.query(`SELECT subscription_status FROM tenants WHERE tenant_id = $1`, [tId]);
        console.log(`New status: ${check.rows[0].subscription_status} (Expected: read_only)`);
    } catch (e) {
        console.error("Test Error:", e);
    } finally {
        process.exit();
    }
}
testFlow();
