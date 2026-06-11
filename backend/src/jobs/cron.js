const cron = require('node-cron');
const db = require('../db/pool');
const { queueDigestEmail } = require('./email.queue');

// 1. Daily Digest at 8:00 AM WAT (which is UTC+1)
// '0 8 * * *' in WAT. In UTC, that would be '0 7 * * *'.
cron.schedule('0 7 * * *', async () => {
    console.log('[Cron] Running daily alert digest...');
    try {
        // Find unacknowledged alerts grouped by tenant
        const query = `
            SELECT a.tenant_id, t.name as supermarket_name, 
                   p.name as product_name, v.company_name as vendor_name, 
                   s.quantity as current_stock, u.email as admin_email
            FROM alerts a
            JOIN tenants t ON a.tenant_id = t.tenant_id
            JOIN products p ON a.product_id = p.product_id
            JOIN vendors v ON a.vendor_id = v.vendor_id
            LEFT JOIN stock_levels s ON a.product_id = s.product_id AND s.tenant_id = a.tenant_id
            JOIN users u ON u.tenant_id = t.tenant_id AND u.role = 'SUPERMARKET_ADMIN'
            WHERE a.status = 'pending'
        `;
        
        const res = await db.query(query);
        const alertsByAdmin = {};

        // Group by admin email
        res.rows.forEach(row => {
            if (!alertsByAdmin[row.admin_email]) {
                alertsByAdmin[row.admin_email] = {
                    supermarket_name: row.supermarket_name,
                    alerts: []
                };
            }
            alertsByAdmin[row.admin_email].alerts.push(row);
        });

        for (const [adminEmail, data] of Object.entries(alertsByAdmin)) {
            await queueDigestEmail(adminEmail, data.supermarket_name, data.alerts);
        }

        console.log(`[Cron] Queued ${Object.keys(alertsByAdmin).length} daily digest emails.`);
    } catch (err) {
        console.error('[Cron] Daily digest failed:', err);
    }
});

// 2. Billing Auto-Deactivation Check (Daily at midnight UTC)
cron.schedule('0 0 * * *', async () => {
    console.log('[Cron] Running daily billing check...');
    try {
        await db.query('BEGIN');
        
        // Deactivate supermarkets whose payment lapsed > 7 days
        await db.query(`
            UPDATE tenants 
            SET subscription_status = 'suspended'
            WHERE subscription_status = 'active'
            AND EXISTS (
                SELECT 1 FROM subscriptions 
                WHERE entity_type = 'tenant' AND entity_id = tenants.tenant_id 
                AND billing_date + INTERVAL '7 days' < CURRENT_TIMESTAMP
            )
        `);

        // Deactivate vendors (read-only) whose payment lapsed
        await db.query(`
            UPDATE vendors 
            SET status = 'read_only'
            WHERE status = 'active'
            AND EXISTS (
                SELECT 1 FROM subscriptions 
                WHERE entity_type = 'vendor' AND entity_id = vendors.vendor_id 
                AND billing_date < CURRENT_TIMESTAMP
            )
        `);

        await db.query('COMMIT');
        console.log('[Cron] Billing check completed.');
    } catch (err) {
        await db.query('ROLLBACK');
        console.error('[Cron] Billing check failed:', err);
    }
});
