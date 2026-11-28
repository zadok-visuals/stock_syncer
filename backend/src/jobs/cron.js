const cron = require('node-cron');
const db = require('../db/pool');
const { queueDigestEmail } = require('./email.queue');
const { sendLicenseReminderEmail } = require('../services/email.service');
const { normaliseCycle, addLicensePeriod, VENDOR_YEARLY_MULTIPLIER } = require('../config/pricing');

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

const { sendAutoRenewWarningEmail, sendAutoRenewReceiptEmail, sendAutoRenewFailedEmail, sendPlanSwitchAppliedEmail } = require('../services/email.service');
const axios = require('axios');

/**
 * Record an auto-renew charge attempt before it is made, so a crash or a
 * never-resolving 3DS charge still leaves a trace. Auto-renew charges were
 * previously invisible to the transactions table entirely.
 */
const openChargeAttempt = async (entityType, entityId, amount, txRef) => {
    try {
        await db.query(
            `INSERT INTO transactions (tx_ref, entity_type, entity_id, amount, status, payment_type)
             VALUES ($1, $2, $3, $4, 'pending', 'auto_renew')`,
            [txRef, entityType, entityId, amount]
        );
    } catch (err) {
        console.error(`[Cron] Failed to open transaction record ${txRef}:`, err.message);
    }
};

/** Close out a charge attempt with the status Flutterwave actually reported. */
const closeChargeAttempt = async (txRef, status, flwRef = null) => {
    try {
        await db.query(
            `UPDATE transactions
             SET status = $1, flw_ref = $2, updated_at = CURRENT_TIMESTAMP
             WHERE tx_ref = $3`,
            [status, flwRef ? String(flwRef) : null, txRef]
        );
    } catch (err) {
        console.error(`[Cron] Failed to close transaction record ${txRef}:`, err.message);
    }
};

/**
 * Read the real transaction status out of a tokenised-charge response.
 *
 * chargeRes.data.status is the API envelope ('success' merely means the call
 * was accepted). The transaction's own status lives at data.data.status and is
 * 'successful', 'pending' (3DS required) or 'failed' (declined).
 */
const chargeOutcome = (chargeRes) => ({
    status: chargeRes?.data?.data?.status || 'unknown',
    flwRef: chargeRes?.data?.data?.id || null,
});

const licenseExpiryCheck = async () => {
    console.log('[Cron] Running license expiry check...');
    let accountsChecked = 0;
    let accountsUpdated = 0;
    let emailsSent = 0;
    let jobStatus = 'success';
    let errorMessage = null;

    try {
        // ── Tenants ──────────────────────────────────────────────────────────
        const tenantsRes = await db.query(`
            SELECT t.tenant_id, t.name, t.subscription_status,
                   t.license_expires_at, t.trial_ends_at, t.last_payment_date, t.billing_cycle,
                   t.pending_billing_cycle, t.flw_card_token, t.auto_renew_enabled, 
                   t.card_last_four, t.card_expiry, t.monthly_fee,
                   u.email, u.name as admin_name
            FROM tenants t
            LEFT JOIN users u ON u.tenant_id = t.tenant_id AND u.role = 'SUPERMARKET_ADMIN'
            WHERE (t.license_expires_at IS NOT NULL OR t.trial_ends_at IS NOT NULL)
        `);

        for (const row of tenantsRes.rows) {
            if (!row.email) continue;
            accountsChecked++;

            const now = new Date();
            const isTrial = row.subscription_status === 'trial';
            const expiryDate = isTrial ? row.trial_ends_at : row.license_expires_at;
            if (!expiryDate) continue;

            const expiry = new Date(expiryDate);
            const diffMs = expiry - now;
            const daysRemaining = Math.floor(diffMs / (1000 * 60 * 60 * 24));

            if (isTrial) {
                // Trial logic (unchanged)
                if (daysRemaining < 0 && !row.last_payment_date && row.subscription_status !== 'read_only' && row.subscription_status !== 'suspended') {
                    await db.query("UPDATE tenants SET subscription_status = 'read_only' WHERE tenant_id = $1", [row.tenant_id]);
                    accountsUpdated++;
                    const emailType = 'TRIAL_ENDED';
                    if (!(await alreadySentRecently(row.email, emailType))) {
                        await sendLicenseReminderEmail(row.email, row.admin_name || row.name, 'supermarket', daysRemaining, row.trial_ends_at, true);
                        emailsSent++;
                    }
                } else if (daysRemaining === 3 || daysRemaining === 1 || daysRemaining === 0) {
                    const emailType = `TRIAL_WARNING_${daysRemaining}`;
                    if (!(await alreadySentRecently(row.email, emailType))) {
                        await sendLicenseReminderEmail(row.email, row.admin_name || row.name, 'supermarket', daysRemaining, row.trial_ends_at, true);
                        emailsSent++;
                    }
                }
            } else {
                // Paid logic
                const cycleToUse = row.pending_billing_cycle || row.billing_cycle || 'monthly';
                const feeToUse = cycleToUse === 'yearly' ? 25000 : 3000;

                // 1. Auto-Renew Warning
                if (row.auto_renew_enabled && daysRemaining === 3 && row.flw_card_token) {
                    const emailType = `AUTO_RENEW_WARNING_3`;
                    if (!(await alreadySentRecently(row.email, emailType))) {
                        await sendAutoRenewWarningEmail(row.email, row.admin_name || row.name, row.license_expires_at, feeToUse, row.card_last_four, cycleToUse);
                        emailsSent++;
                    }
                }

                // 2. Auto-Renewal Execution
                if (row.auto_renew_enabled && row.flw_card_token && (daysRemaining === 1 || daysRemaining === 0)) {
                    const txRef = `tx-tenant-${row.tenant_id}-ar-${Date.now()}`;
                    await openChargeAttempt('tenant', row.tenant_id, feeToUse, txRef);

                    // Try to charge
                    try {
                        const chargeRes = await axios.post('https://api.flutterwave.com/v3/tokenized-charges', {
                            token: row.flw_card_token,
                            currency: 'NGN',
                            amount: feeToUse,
                            email: row.email,
                            tx_ref: txRef
                        }, {
                            headers: { Authorization: `Bearer ${process.env.FLW_SECRET_KEY}` }
                        });

                        const { status: chargeStatus, flwRef } = chargeOutcome(chargeRes);

                        if (chargeStatus === 'successful') {
                            await closeChargeAttempt(txRef, 'successful', flwRef);

                            const newExpiry = addLicensePeriod(cycleToUse);

                            await db.query(`
                                UPDATE tenants
                                SET last_payment_date = $1, next_billing_date = $2, license_expires_at = $3,
                                    billing_cycle = $4, monthly_fee = $5, pending_billing_cycle = NULL,
                                    last_auto_renew_status = 'success', subscription_status = 'active'
                                WHERE tenant_id = $6
                            `, [now, newExpiry, newExpiry, cycleToUse, feeToUse, row.tenant_id]);

                            accountsUpdated++;

                            if (row.pending_billing_cycle) {
                                await sendPlanSwitchAppliedEmail(row.email, row.admin_name || row.name, cycleToUse, newExpiry, feeToUse);
                            } else {
                                await sendAutoRenewReceiptEmail(row.email, row.admin_name || row.name, feeToUse, newExpiry, cycleToUse, row.card_last_four);
                            }
                            emailsSent++;
                            continue; // Successfully renewed, skip standard expiry
                        }

                        // Not successful: the licence is NOT extended.
                        console.error(
                            `[Cron] Tenant ${row.tenant_id} auto-renew not completed: ` +
                            `transaction status '${chargeStatus}' for ${feeToUse} (tx_ref=${txRef}, flw_ref=${flwRef})`
                        );
                        await closeChargeAttempt(txRef, chargeStatus === 'pending' ? 'pending' : 'failed', flwRef);

                        if (chargeStatus === 'pending') {
                            // 3DS or similar is outstanding; it may still settle via
                            // the webhook. Leave auto-renew on, say nothing yet, and
                            // let the standard reminders run.
                            await db.query("UPDATE tenants SET last_auto_renew_status = 'pending' WHERE tenant_id = $1", [row.tenant_id]);
                        } else {
                            await db.query("UPDATE tenants SET auto_renew_enabled = FALSE, last_auto_renew_status = 'failed' WHERE tenant_id = $1", [row.tenant_id]);
                            await sendAutoRenewFailedEmail(row.email, row.admin_name || row.name, feeToUse, row.card_last_four);
                            emailsSent++;
                            accountsUpdated++;
                        }
                        row.auto_renew_enabled = false; // So it falls through to manual expiry
                    } catch (chargeErr) {
                        console.error(`[Cron] Tenant ${row.tenant_id} auto-renew request failed:`, chargeErr.response?.data || chargeErr.message);
                        await closeChargeAttempt(txRef, 'failed');
                        await db.query("UPDATE tenants SET auto_renew_enabled = FALSE, last_auto_renew_status = 'failed' WHERE tenant_id = $1", [row.tenant_id]);
                        await sendAutoRenewFailedEmail(row.email, row.admin_name || row.name, feeToUse, row.card_last_four);
                        emailsSent++;
                        accountsUpdated++;
                        row.auto_renew_enabled = false; // So it falls through to manual expiry
                    }
                }

                // 3. Manual Expiry & Pending Switch Application (if no auto-renew happened)
                if (daysRemaining < 0) {
                    if (row.pending_billing_cycle) {
                        await db.query(`
                            UPDATE tenants SET billing_cycle = $1, monthly_fee = $2, pending_billing_cycle = NULL
                            WHERE tenant_id = $3
                        `, [cycleToUse, feeToUse, row.tenant_id]);
                        accountsUpdated++;
                        await sendPlanSwitchAppliedEmail(row.email, row.admin_name || row.name, cycleToUse, row.license_expires_at, null);
                        emailsSent++;
                    }

                    if (daysRemaining < -7 && row.subscription_status !== 'read_only' && row.subscription_status !== 'suspended') {
                        await db.query("UPDATE tenants SET subscription_status = 'read_only' WHERE tenant_id = $1", [row.tenant_id]);
                        accountsUpdated++;
                    }
                }

                // Standard manual reminders
                if (!row.auto_renew_enabled) {
                    const shouldSend = REMINDER_DAYS.has(daysRemaining) || (daysRemaining < 0 && Math.abs(daysRemaining) % 3 === 0);
                    if (shouldSend) {
                        const emailType = daysRemaining === 0 ? 'LICENSE_EXPIRED_TODAY'
                            : daysRemaining < 0 ? 'LICENSE_OVERDUE'
                            : daysRemaining === 1 ? 'LICENSE_EXPIRES_TOMORROW'
                            : `LICENSE_EXPIRES_IN_${daysRemaining}`;

                        if (!(await alreadySentRecently(row.email, emailType))) {
                            await sendLicenseReminderEmail(row.email, row.admin_name || row.name, 'supermarket', daysRemaining, row.license_expires_at);
                            emailsSent++;
                        }
                    }
                }
            }
        }

        // ── Vendors ──────────────────────────────────────────────────────────
        const vendorsRes = await db.query(`
            SELECT v.vendor_id, v.company_name, v.status,
                   v.license_expires_at, v.trial_ends_at, v.last_payment_date, v.billing_cycle, v.email,
                   v.pending_billing_cycle, v.flw_card_token, v.auto_renew_enabled, 
                   v.card_last_four, v.card_expiry, v.monthly_fee
            FROM vendors v
            WHERE (v.license_expires_at IS NOT NULL OR v.trial_ends_at IS NOT NULL)
              AND v.email IS NOT NULL
        `);

        for (const row of vendorsRes.rows) {
            // CSV-autocreated vendors are inserted with email = '', which passes
            // the query's IS NOT NULL filter and then fails at the provider.
            if (!row.email || !String(row.email).trim()) continue;
            accountsChecked++;
            const now = new Date();
            const isTrial = row.status === 'trial';
            const expiryDate = isTrial ? row.trial_ends_at : row.license_expires_at;
            if (!expiryDate) continue;

            const expiry = new Date(expiryDate);
            const diffMs = expiry - now;
            const daysRemaining = Math.floor(diffMs / (1000 * 60 * 60 * 24));

            if (isTrial) {
                if (daysRemaining < 0 && !row.last_payment_date && row.status !== 'read_only') {
                    await db.query("UPDATE vendors SET status = 'read_only' WHERE vendor_id = $1", [row.vendor_id]);
                    accountsUpdated++;
                    const emailType = 'TRIAL_ENDED';
                    if (!(await alreadySentRecently(row.email, emailType))) {
                        await sendLicenseReminderEmail(row.email, row.company_name, 'vendor', daysRemaining, row.trial_ends_at, true);
                        emailsSent++;
                    }
                } else if (daysRemaining === 3 || daysRemaining === 1 || daysRemaining === 0) {
                    const emailType = `TRIAL_WARNING_${daysRemaining}`;
                    if (!(await alreadySentRecently(row.email, emailType))) {
                        await sendLicenseReminderEmail(row.email, row.company_name, 'vendor', daysRemaining, row.trial_ends_at, true);
                        emailsSent++;
                    }
                }
            } else {
                const cycleToUse = row.pending_billing_cycle || row.billing_cycle || 'monthly';

                // fn_calculate_vendor_fee reads vendors.billing_cycle itself, so it
                // already returns the yearly figure for a vendor on a yearly cycle
                // (15000/25000/45000 rather than 1500/2500/4500).
                let feeToUseRes = await db.query('SELECT fn_calculate_vendor_fee($1) as fee', [row.vendor_id]);
                let feeToUse = parseFloat(feeToUseRes.rows[0].fee);

                // The figure above is denominated in the vendor's STORED cycle.
                // Convert only when the cycle we are about to charge for differs,
                // which happens while a vendor is mid-switch (pending_billing_cycle
                // set but not yet applied). Multiplying unconditionally charged
                // every established yearly vendor ten times over.
                const storedCycle = normaliseCycle(row.billing_cycle);
                if (cycleToUse === 'yearly' && storedCycle === 'monthly') {
                    feeToUse = feeToUse * VENDOR_YEARLY_MULTIPLIER;
                } else if (cycleToUse === 'monthly' && storedCycle === 'yearly') {
                    feeToUse = feeToUse / VENDOR_YEARLY_MULTIPLIER;
                }

                // 1. Auto-Renew Warning
                if (row.auto_renew_enabled && daysRemaining === 3 && row.flw_card_token) {
                    const emailType = `AUTO_RENEW_WARNING_3`;
                    if (!(await alreadySentRecently(row.email, emailType))) {
                        await sendAutoRenewWarningEmail(row.email, row.company_name, row.license_expires_at, feeToUse, row.card_last_four, cycleToUse);
                        emailsSent++;
                    }
                }

                // 2. Auto-Renewal Execution
                if (row.auto_renew_enabled && row.flw_card_token && (daysRemaining === 1 || daysRemaining === 0)) {
                    const txRef = `tx-vendor-${row.vendor_id}-ar-${Date.now()}`;
                    await openChargeAttempt('vendor', row.vendor_id, feeToUse, txRef);

                    try {
                        const chargeRes = await axios.post('https://api.flutterwave.com/v3/tokenized-charges', {
                            token: row.flw_card_token,
                            currency: 'NGN',
                            amount: feeToUse,
                            email: row.email,
                            tx_ref: txRef
                        }, {
                            headers: { Authorization: `Bearer ${process.env.FLW_SECRET_KEY}` }
                        });

                        const { status: chargeStatus, flwRef } = chargeOutcome(chargeRes);

                        if (chargeStatus === 'successful') {
                            await closeChargeAttempt(txRef, 'successful', flwRef);

                            const newExpiry = addLicensePeriod(cycleToUse);

                            await db.query(`
                                UPDATE vendors
                                SET last_payment_date = $1, next_billing_date = $2, license_expires_at = $3,
                                    billing_cycle = $4, pending_billing_cycle = NULL,
                                    last_auto_renew_status = 'success', status = 'active'
                                WHERE vendor_id = $5
                            `, [now, newExpiry, newExpiry, cycleToUse, row.vendor_id]);

                            // Re-sync monthly fee based on the newly applied cycle
                            await db.query('UPDATE vendors SET monthly_fee = fn_calculate_vendor_fee(vendor_id) WHERE vendor_id = $1', [row.vendor_id]);

                            accountsUpdated++;

                            if (row.pending_billing_cycle) {
                                await sendPlanSwitchAppliedEmail(row.email, row.company_name, cycleToUse, newExpiry, feeToUse);
                            } else {
                                await sendAutoRenewReceiptEmail(row.email, row.company_name, feeToUse, newExpiry, cycleToUse, row.card_last_four);
                            }
                            emailsSent++;
                            continue;
                        }

                        // Not successful: the licence is NOT extended.
                        console.error(
                            `[Cron] Vendor ${row.vendor_id} auto-renew not completed: ` +
                            `transaction status '${chargeStatus}' for ${feeToUse} (tx_ref=${txRef}, flw_ref=${flwRef})`
                        );
                        await closeChargeAttempt(txRef, chargeStatus === 'pending' ? 'pending' : 'failed', flwRef);

                        if (chargeStatus === 'pending') {
                            await db.query("UPDATE vendors SET last_auto_renew_status = 'pending' WHERE vendor_id = $1", [row.vendor_id]);
                        } else {
                            await db.query("UPDATE vendors SET auto_renew_enabled = FALSE, last_auto_renew_status = 'failed' WHERE vendor_id = $1", [row.vendor_id]);
                            await sendAutoRenewFailedEmail(row.email, row.company_name, feeToUse, row.card_last_four);
                            emailsSent++;
                            accountsUpdated++;
                        }
                        row.auto_renew_enabled = false;
                    } catch (chargeErr) {
                        console.error(`[Cron] Vendor ${row.vendor_id} auto-renew request failed:`, chargeErr.response?.data || chargeErr.message);
                        await closeChargeAttempt(txRef, 'failed');
                        await db.query("UPDATE vendors SET auto_renew_enabled = FALSE, last_auto_renew_status = 'failed' WHERE vendor_id = $1", [row.vendor_id]);
                        await sendAutoRenewFailedEmail(row.email, row.company_name, feeToUse, row.card_last_four);
                        emailsSent++;
                        accountsUpdated++;
                        row.auto_renew_enabled = false;
                    }
                }

                // 3. Manual Expiry & Pending Switch Application
                if (daysRemaining < 0) {
                    if (row.pending_billing_cycle) {
                        await db.query(`
                            UPDATE vendors SET billing_cycle = $1, pending_billing_cycle = NULL
                            WHERE vendor_id = $2
                        `, [cycleToUse, row.vendor_id]);
                        await db.query('UPDATE vendors SET monthly_fee = fn_calculate_vendor_fee(vendor_id) WHERE vendor_id = $1', [row.vendor_id]);
                        accountsUpdated++;
                        await sendPlanSwitchAppliedEmail(row.email, row.company_name, cycleToUse, row.license_expires_at, null);
                        emailsSent++;
                    }

                    if (daysRemaining < -7 && row.status === 'active') {
                        await db.query("UPDATE vendors SET status = 'read_only' WHERE vendor_id = $1", [row.vendor_id]);
                        accountsUpdated++;
                    }
                }

                if (!row.auto_renew_enabled) {
                    const shouldSend = REMINDER_DAYS.has(daysRemaining) || (daysRemaining < 0 && Math.abs(daysRemaining) % 3 === 0);
                    if (shouldSend) {
                        const emailType = daysRemaining === 0 ? 'LICENSE_EXPIRED_TODAY'
                            : daysRemaining < 0 ? 'LICENSE_OVERDUE'
                            : daysRemaining === 1 ? 'LICENSE_EXPIRES_TOMORROW'
                            : `LICENSE_EXPIRES_IN_${daysRemaining}`;

                        if (!(await alreadySentRecently(row.email, emailType))) {
                            await sendLicenseReminderEmail(row.email, row.company_name, 'vendor', daysRemaining, row.license_expires_at);
                            emailsSent++;
                        }
                    }
                }
            }
        }

        console.log('[Cron] License expiry check complete.');
    } catch (err) {
        console.error('[Cron] License expiry check failed:', err);
        jobStatus = 'failed';
        errorMessage = err.message;
    } finally {
        try {
            await db.query(`
                INSERT INTO job_run_logs (job_name, accounts_checked, accounts_updated, emails_sent, status, error_message)
                VALUES ($1, $2, $3, $4, $5, $6)
            `, ['daily-license-check', accountsChecked, accountsUpdated, emailsSent, jobStatus, errorMessage]);
        } catch (logErr) {
            console.error('[Cron] Failed to log job run:', logErr);
        }
    }
    
    return { accountsChecked, accountsUpdated, emailsSent, jobStatus };
};

// Run at 07:05 UTC daily (avoids collision with digest at 07:00)
cron.schedule('5 7 * * *', licenseExpiryCheck);

// Export so it can be called manually in tests or via API
module.exports = { licenseExpiryCheck };
