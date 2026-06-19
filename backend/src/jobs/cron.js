const cron = require('node-cron');
const db = require('../db/pool');
const { queueDigestEmail } = require('./email.queue');
const { sendLicenseReminderEmail } = require('../services/email.service');

// ─── 1. Daily Alert Digest — 8:00 AM WAT (07:00 UTC) ────────────────────────
cron.schedule('0 7 * * *', async () => {
    console.log('[Cron] Running daily alert digest...');
    try {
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

// ─── 2. License Expiry Check — 07:05 UTC daily ───────────────────────────────
// Milestones: 7, 3, 1 days before; on expiry day (0); every 3 days overdue
// Accounts suspended after 7-day grace period

const REMINDER_DAYS = new Set([7, 3, 1, 0]);

/**
 * Check if we already sent a license reminder of this type to this email
 * within the last 2 days (prevents duplicate sends on re-runs).
 */
const alreadySentRecently = async (email, emailType, withinHours = 47) => {
    const result = await db.query(`
        SELECT 1 FROM email_logs
        WHERE recipient_email = $1
          AND email_type = $2
          AND sent_at > NOW() - INTERVAL '${withinHours} hours'
        LIMIT 1
    `, [email, emailType]);
    return result.rows.length > 0;
};

const licenseExpiryCheck = async () => {
    console.log('[Cron] Running license expiry check...');

    try {
        // ── Tenants ──────────────────────────────────────────────────────────
        const tenantsRes = await db.query(`
            SELECT t.tenant_id, t.name, t.subscription_status,
                   t.license_expires_at, t.trial_ends_at, t.last_payment_date, t.billing_cycle,
                   u.email, u.name as admin_name
            FROM tenants t
            LEFT JOIN users u ON u.tenant_id = t.tenant_id AND u.role = 'SUPERMARKET_ADMIN'
            WHERE (t.license_expires_at IS NOT NULL OR t.trial_ends_at IS NOT NULL)
        `);

        for (const row of tenantsRes.rows) {
            if (!row.email) continue;

            const now = new Date();
            const isTrial = row.subscription_status === 'trial';
            const expiryDate = isTrial ? row.trial_ends_at : row.license_expires_at;
            if (!expiryDate) continue;

            const expiry = new Date(expiryDate);
            const diffMs = expiry - now;
            const daysRemaining = Math.floor(diffMs / (1000 * 60 * 60 * 24));

            if (isTrial) {
                // Trial specific logic
                if (daysRemaining < 0 && !row.last_payment_date && row.subscription_status !== 'suspended') {
                    await db.query("UPDATE tenants SET subscription_status = 'suspended' WHERE tenant_id = $1", [row.tenant_id]);
                    console.log(`[Cron] Trial ended, suspended tenant: ${row.name}`);
                    const emailType = 'TRIAL_ENDED';
                    if (!(await alreadySentRecently(row.email, emailType))) {
                        console.log(`\n========================================`);
                        console.log(`MOCK EMAIL: Your StockSync trial has ended`);
                        console.log(`To: ${row.email}`);
                        console.log(`Body: Your free trial has ended and your account is now restricted. To restore full access, please choose a plan and complete payment. [Choose a Plan]`);
                        console.log(`========================================\n`);
                        await db.query(`INSERT INTO email_logs (recipient_email, email_type, status) VALUES ($1, $2, 'sent')`, [row.email, emailType]);
                    }
                } else if (daysRemaining === 3 || daysRemaining === 1 || daysRemaining === 0) {
                    const emailType = `TRIAL_WARNING_${daysRemaining}`;
                    if (!(await alreadySentRecently(row.email, emailType))) {
                        console.log(`\n========================================`);
                        console.log(`MOCK EMAIL: Your StockSync trial ends in ${daysRemaining} days`);
                        console.log(`To: ${row.email}`);
                        console.log(`Body: Your 14-day free trial ends on ${expiry.toDateString()}. To continue using StockSync without interruption, please choose a plan and complete payment.`);
                        console.log(`========================================\n`);
                        await db.query(`INSERT INTO email_logs (recipient_email, email_type, status) VALUES ($1, $2, 'sent')`, [row.email, emailType]);
                    }
                }
            } else {
                // Standard License logic
                if (daysRemaining < -7 && row.subscription_status !== 'suspended') {
                    await db.query("UPDATE tenants SET subscription_status = 'suspended' WHERE tenant_id = $1", [row.tenant_id]);
                    console.log(`[Cron] Suspended tenant: ${row.name}`);
                }

                const shouldSend = REMINDER_DAYS.has(daysRemaining) || (daysRemaining < 0 && Math.abs(daysRemaining) % 3 === 0);
                if (shouldSend) {
                    const emailType = daysRemaining === 0 ? 'LICENSE_EXPIRED_TODAY'
                        : daysRemaining < 0 ? 'LICENSE_OVERDUE'
                        : daysRemaining === 1 ? 'LICENSE_EXPIRES_TOMORROW'
                        : `LICENSE_EXPIRES_IN_${daysRemaining}`;

                    if (!(await alreadySentRecently(row.email, emailType))) {
                        await sendLicenseReminderEmail(row.email, row.admin_name || row.name, 'supermarket', daysRemaining, row.license_expires_at);
                    }
                }
            }
        }

        // ── Vendors ──────────────────────────────────────────────────────────
        const vendorsRes = await db.query(`
            SELECT v.vendor_id, v.company_name, v.status,
                   v.license_expires_at, v.trial_ends_at, v.last_payment_date, v.billing_cycle, v.email
            FROM vendors v
            WHERE (v.license_expires_at IS NOT NULL OR v.trial_ends_at IS NOT NULL)
              AND v.email IS NOT NULL
        `);

        for (const row of vendorsRes.rows) {
            const now = new Date();
            const isTrial = row.status === 'trial';
            const expiryDate = isTrial ? row.trial_ends_at : row.license_expires_at;
            if (!expiryDate) continue;

            const expiry = new Date(expiryDate);
            const diffMs = expiry - now;
            const daysRemaining = Math.floor(diffMs / (1000 * 60 * 60 * 24));

            if (isTrial) {
                // Trial specific logic
                if (daysRemaining < 0 && !row.last_payment_date && row.status !== 'read_only') {
                    await db.query("UPDATE vendors SET status = 'read_only' WHERE vendor_id = $1", [row.vendor_id]);
                    console.log(`[Cron] Trial ended, read_only vendor: ${row.company_name}`);
                    const emailType = 'TRIAL_ENDED';
                    if (!(await alreadySentRecently(row.email, emailType))) {
                        console.log(`\n========================================`);
                        console.log(`MOCK EMAIL: Your StockSync trial has ended`);
                        console.log(`To: ${row.email}`);
                        console.log(`Body: Your free trial has ended and your account is now restricted. To restore full access, please choose a plan and complete payment. [Choose a Plan]`);
                        console.log(`========================================\n`);
                        await db.query(`INSERT INTO email_logs (recipient_email, email_type, status) VALUES ($1, $2, 'sent')`, [row.email, emailType]);
                    }
                } else if (daysRemaining === 3 || daysRemaining === 1 || daysRemaining === 0) {
                    const emailType = `TRIAL_WARNING_${daysRemaining}`;
                    if (!(await alreadySentRecently(row.email, emailType))) {
                        console.log(`\n========================================`);
                        console.log(`MOCK EMAIL: Your StockSync trial ends in ${daysRemaining} days`);
                        console.log(`To: ${row.email}`);
                        console.log(`Body: Your 14-day free trial ends on ${expiry.toDateString()}. To continue using StockSync without interruption, please choose a plan and complete payment.`);
                        console.log(`========================================\n`);
                        await db.query(`INSERT INTO email_logs (recipient_email, email_type, status) VALUES ($1, $2, 'sent')`, [row.email, emailType]);
                    }
                }
            } else {
                // Standard License logic
                if (daysRemaining < -7 && row.status === 'active') {
                    await db.query("UPDATE vendors SET status = 'read_only' WHERE vendor_id = $1", [row.vendor_id]);
                    console.log(`[Cron] Set vendor to read_only: ${row.company_name}`);
                }

                const shouldSend = REMINDER_DAYS.has(daysRemaining) || (daysRemaining < 0 && Math.abs(daysRemaining) % 3 === 0);
                if (shouldSend) {
                    const emailType = daysRemaining === 0 ? 'LICENSE_EXPIRED_TODAY'
                        : daysRemaining < 0 ? 'LICENSE_OVERDUE'
                        : daysRemaining === 1 ? 'LICENSE_EXPIRES_TOMORROW'
                        : `LICENSE_EXPIRES_IN_${daysRemaining}`;

                    if (!(await alreadySentRecently(row.email, emailType))) {
                        await sendLicenseReminderEmail(row.email, row.company_name, 'vendor', daysRemaining, row.license_expires_at);
                    }
                }
            }
        }

        console.log('[Cron] License expiry check complete.');
    } catch (err) {
        console.error('[Cron] License expiry check failed:', err);
    }
};

// Run at 07:05 UTC daily (avoids collision with digest at 07:00)
cron.schedule('5 7 * * *', licenseExpiryCheck);

// Export so it can be called manually in tests
module.exports = { licenseExpiryCheck };
