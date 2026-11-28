const db = require('../db/pool');
const axios = require('axios');
const crypto = require('crypto');
const { tenantFee, normaliseCycle, addLicensePeriod } = require('../config/pricing');

/**
 * Tolerance when comparing the amount Flutterwave reports as paid against the
 * fee we expect. Guards against float representation, not against underpayment.
 */
const AMOUNT_EPSILON = 0.01;

/**
 * Derive, server-side, what this entity actually owes right now.
 *
 * The client is never trusted for the amount. For tenants the fee is whatever
 * a Super Admin has set on the row, falling back to the standard price for the
 * billing cycle. For vendors it is fn_calculate_vendor_fee(), which already
 * accounts for the billing cycle, unless a Super Admin has pinned a manual
 * tier override.
 *
 * @returns {Promise<{entity: object, cycle: string, expected: number}|null>}
 *          null when the entity does not exist.
 */
const getExpectedFee = async (entityType, entityId) => {
    if (entityType === 'tenant') {
        const result = await db.query(
            `SELECT tenant_id, name, subscription_status AS status, monthly_fee,
                    billing_cycle, license_expires_at
             FROM tenants WHERE tenant_id = $1`,
            [entityId]
        );
        const entity = result.rows[0];
        if (!entity) return null;

        const cycle = normaliseCycle(entity.billing_cycle);
        const stored = parseFloat(entity.monthly_fee || 0);
        return { entity, cycle, expected: stored > 0 ? stored : tenantFee(cycle) };
    }

    if (entityType === 'vendor') {
        const result = await db.query(
            `SELECT vendor_id, company_name, email, status, monthly_fee,
                    billing_cycle, tier_override, license_expires_at
             FROM vendors WHERE vendor_id = $1`,
            [entityId]
        );
        const entity = result.rows[0];
        if (!entity) return null;

        const cycle = normaliseCycle(entity.billing_cycle);
        const stored = parseFloat(entity.monthly_fee || 0);

        // A manual tier override is authoritative — do not recompute over it.
        if (entity.tier_override) {
            return { entity, cycle, expected: stored };
        }

        const feeRes = await db.query('SELECT fn_calculate_vendor_fee($1) AS fee', [entityId]);
        const computed = parseFloat(feeRes.rows[0]?.fee || 0);
        return { entity, cycle, expected: computed > 0 ? computed : stored };
    }

    return null;
};

/**
 * Does the caller own the billing entity they are acting on?
 *
 * Every payment endpoint takes entityId from the request body, so without
 * this any authenticated user could pay for, or strip the saved card from,
 * any other tenant or vendor by guessing its id.
 *
 * Super Admins are deliberately not granted a pass here — they administer
 * billing through /api/super-admin/billing/*, which is role-guarded.
 */
const ownsEntity = (user, entityType, entityId) => {
    if (!user || !entityType || !entityId) return false;

    const target = String(entityId).toLowerCase();

    if (entityType === 'tenant') {
        return user.role === 'SUPERMARKET_ADMIN'
            && !!user.tenantId
            && String(user.tenantId).toLowerCase() === target;
    }

    if (entityType === 'vendor') {
        return user.role === 'VENDOR'
            && !!user.vendorId
            && String(user.vendorId).toLowerCase() === target;
    }

    return false;
};

exports.initiatePayment = async (req, res) => {
    try {
        const { entityId, entityType, email, name } = req.body;

        if (!entityId || !entityType || !email) {
            return res.status(400).json({ error: 'Missing required parameters' });
        }

        if (entityType !== 'tenant' && entityType !== 'vendor') {
            return res.status(400).json({ error: 'entityType must be "tenant" or "vendor"' });
        }

        if (!ownsEntity(req.user, entityType, entityId)) {
            console.warn(`[Payment] user ${req.user?.id} (${req.user?.role}) attempted to initiate payment for ${entityType} ${entityId}`);
            return res.status(403).json({ error: 'Forbidden' });
        }

        // The amount is derived here, server-side. Anything the client sent is ignored.
        const feeInfo = await getExpectedFee(entityType, entityId);

        if (!feeInfo) {
            return res.status(404).json({ error: 'Account not found' });
        }

        const { entity, expected } = feeInfo;

        if (!(expected > 0)) {
            return res.status(400).json({
                error: 'There is no subscription fee due on this account at the moment.'
            });
        }

        // Duplicate Payment Guard
        if (entity.status === 'active' && entity.license_expires_at) {
            const expiry = new Date(entity.license_expires_at);
            const daysRemaining = Math.floor((expiry - new Date()) / (1000 * 60 * 60 * 24));

            if (daysRemaining > 7) {
                return res.status(400).json({
                    error: `You already have an active plan running until ${expiry.toLocaleDateString()}. Renewal will be available closer to your expiry date.`
                });
            }
        }

        const tx_ref = `tx-${entityType}-${entityId}-${Date.now()}`;

        await db.query(
            "INSERT INTO transactions (tx_ref, entity_type, entity_id, amount, status) VALUES ($1, $2, $3, $4, 'pending')",
            [tx_ref, entityType, entityId, expected]
        );

        // The client must use the amount we return, not one of its own choosing.
        res.json({ tx_ref, amount: expected });
    } catch (err) {
        console.error('Error initiating payment:', err);
        res.status(500).json({ error: 'Payment processing failed' });
    }
};

exports.verifyPayment = async (req, res) => {
    try {
        const { transaction_id, tx_ref } = req.body;

        if (!transaction_id || !tx_ref) {
            return res.status(400).json({ error: 'Missing transaction references' });
        }

        // Verify with Flutterwave
        const response = await axios.get(`https://api.flutterwave.com/v3/transactions/${transaction_id}/verify`, {
            headers: {
                Authorization: `Bearer ${process.env.FLW_SECRET_KEY}`
            }
        });

        const data = response.data.data;

        if (data.status === "successful" && data.tx_ref === tx_ref) {
            const outcome = await handleSuccessfulPayment(tx_ref, data.id, data.amount, data.card);

            if (!outcome.ok) {
                if (outcome.reason === 'amount_mismatch') {
                    return res.status(400).json({
                        error: 'The amount paid does not cover the subscription fee for this account. Our team has been notified.'
                    });
                }
                // Already processed, or no matching pending transaction.
                return res.json({ message: 'Payment already recorded' });
            }

            return res.json({ message: 'Payment verified successfully' });
        }

        await db.query("UPDATE transactions SET status = 'failed', flw_ref = $1, updated_at = CURRENT_TIMESTAMP WHERE tx_ref = $2", [data.id, tx_ref]);
        return res.status(400).json({ error: 'Payment verification failed' });
    } catch (err) {
        console.error('Error verifying payment:', err.response?.data || err.message);
        res.status(500).json({ error: 'Payment processing failed' });
    }
};

/**
 * Timing-safe comparison of the webhook signature.
 *
 * Flutterwave's `verif-hash` header is NOT an HMAC of the payload — it is a
 * static secret you configure in the dashboard under Settings > Webhooks
 * ("Secret hash") and which Flutterwave then echoes back on every call. So the
 * check is a constant-time string compare against the configured value, not a
 * recomputed digest.
 *
 * Set FLW_WEBHOOK_HASH to whatever is in that dashboard field. FLW_SECRET_KEY
 * is accepted as a fallback for deployments that reused the API key there.
 */
const webhookSignatureIsValid = (signature) => {
    const expected = process.env.FLW_WEBHOOK_HASH || process.env.FLW_SECRET_KEY;

    if (!expected) {
        console.error('FATAL: neither FLW_WEBHOOK_HASH nor FLW_SECRET_KEY is set — rejecting webhook');
        return false;
    }

    if (typeof signature !== 'string' || signature.length === 0) return false;

    const a = Buffer.from(signature, 'utf8');
    const b = Buffer.from(expected, 'utf8');

    // timingSafeEqual throws on a length mismatch, so compare lengths first.
    if (a.length !== b.length) return false;

    return crypto.timingSafeEqual(a, b);
};

exports.webhook = async (req, res) => {
    if (!webhookSignatureIsValid(req.headers['verif-hash'])) {
        // This request isn't from Flutterwave; discard
        return res.status(401).end();
    }

    const payload = req.body;

    // Check if it's a successful payment
    if (payload.event === 'charge.completed' && payload.data.status === 'successful') {
        try {
            const outcome = await handleSuccessfulPayment(payload.data.tx_ref, payload.data.id, payload.data.amount, payload.data.card);

            if (!outcome.ok && outcome.reason === 'amount_mismatch') {
                return res.status(400).end();
            }

            res.status(200).end();
        } catch (err) {
            console.error('Webhook processing error:', err);
            res.status(500).end();
        }
    } else {
        res.status(200).end();
    }
};

/**
 * Record a confirmed payment and extend the licence.
 *
 * Refuses to activate anything when the amount actually paid is short of the
 * fee the entity owes, re-derived from the database at this moment rather than
 * trusting the amount stored when the payment was initiated.
 *
 * @returns {Promise<{ok: boolean, reason?: string}>}
 */
async function handleSuccessfulPayment(tx_ref, flw_ref, amountPaid, cardData) {
    const txCheck = await db.query("SELECT * FROM transactions WHERE tx_ref = $1 AND status = 'pending'", [tx_ref]);
    if (txCheck.rows.length === 0) return { ok: false, reason: 'not_pending' }; // Already processed or not found

    const tx = txCheck.rows[0];
    const { entity_type, entity_id } = tx;

    const feeInfo = await getExpectedFee(entity_type, entity_id);
    if (!feeInfo) {
        console.error(`[Payment] ${tx_ref}: ${entity_type} ${entity_id} no longer exists — refusing to activate`);
        await db.query(
            "UPDATE transactions SET status = 'failed', flw_ref = $1, updated_at = CURRENT_TIMESTAMP WHERE transaction_id = $2",
            [flw_ref, tx.transaction_id]
        );
        return { ok: false, reason: 'entity_missing' };
    }

    const paid = parseFloat(amountPaid || 0);
    const expected = parseFloat(feeInfo.expected || 0);

    if (paid + AMOUNT_EPSILON < expected) {
        console.error(
            `[Payment] UNDERPAYMENT on ${tx_ref}: ${entity_type} ${entity_id} paid ${paid} ` +
            `but owes ${expected} (billing_cycle=${feeInfo.cycle}, flw_ref=${flw_ref}). Subscription NOT activated.`
        );
        await db.query(
            "UPDATE transactions SET status = 'underpaid', flw_ref = $1, amount = $2, updated_at = CURRENT_TIMESTAMP WHERE transaction_id = $3",
            [flw_ref, paid, tx.transaction_id]
        );
        return { ok: false, reason: 'amount_mismatch' };
    }

    // Mark as successful, recording what was actually paid.
    await db.query(
        "UPDATE transactions SET status = 'successful', flw_ref = $1, amount = $2, updated_at = CURRENT_TIMESTAMP WHERE transaction_id = $3",
        [flw_ref, paid, tx.transaction_id]
    );

    const now = new Date();
    const nextMonth = new Date(now);
    nextMonth.setMonth(nextMonth.getMonth() + 1);

    // Mirrors markTenantPaid: the licence runs for a full cycle from today.
    const licenseExpiry = addLicensePeriod(feeInfo.cycle, now);

    // Save the card only when we do not already hold a token for this entity.
    const hasCardToken = cardData && cardData.token;
    const cardUpdate = hasCardToken
        ? ', flw_card_token = $5, card_last_four = $6, card_expiry = $7'
        : '';
    const cardValues = hasCardToken
        ? [cardData.token, cardData.last_4digits, cardData.expiry]
        : [];

    const table = entity_type === 'vendor' ? 'vendors' : 'tenants';
    const idColumn = entity_type === 'vendor' ? 'vendor_id' : 'tenant_id';
    const statusColumn = entity_type === 'vendor' ? 'status' : 'subscription_status';

    const baseSet = `last_payment_date = $1, next_billing_date = $2, license_expires_at = $3, ${statusColumn} = 'active'`;
    const baseParams = [now, nextMonth, licenseExpiry, entity_id];

    if (hasCardToken) {
        const withCard = await db.query(
            `UPDATE ${table} SET ${baseSet}${cardUpdate}
             WHERE ${idColumn} = $4 AND (flw_card_token IS NULL OR flw_card_token = '')`,
            [...baseParams, ...cardValues]
        );

        if (withCard.rowCount === 0) {
            // A card is already on file — renew without replacing it.
            await db.query(
                `UPDATE ${table} SET ${baseSet} WHERE ${idColumn} = $4`,
                baseParams
            );
        }
    } else {
        await db.query(
            `UPDATE ${table} SET ${baseSet} WHERE ${idColumn} = $4`,
            baseParams
        );
    }

    return { ok: true };
}

// ─── Auto-Renew Endpoints ───────────────────────────────────────────────────

exports.toggleAutoRenew = async (req, res) => {
    try {
        const { entityId, entityType, enabled } = req.body;

        if (!entityId || !entityType || typeof enabled !== 'boolean') {
            return res.status(400).json({ error: 'Missing parameters' });
        }

        if (!ownsEntity(req.user, entityType, entityId)) {
            console.warn(`[Payment] user ${req.user?.id} (${req.user?.role}) attempted to toggle auto-renew for ${entityType} ${entityId}`);
            return res.status(403).json({ error: 'Forbidden' });
        }

        const table = entityType === 'vendor' ? 'vendors' : 'tenants';
        const idCol = entityType === 'vendor' ? 'vendor_id' : 'tenant_id';

        await db.query(`UPDATE ${table} SET auto_renew_enabled = $1 WHERE ${idCol} = $2`, [enabled, entityId]);

        res.json({ message: 'Auto-renewal updated', enabled });
    } catch (err) {
        console.error('Error toggling auto-renew:', err);
        res.status(500).json({ error: 'Failed to update auto-renewal' });
    }
};

exports.removeSavedCard = async (req, res) => {
    try {
        const { entityId, entityType } = req.body;

        if (!entityId || !entityType) {
            return res.status(400).json({ error: 'Missing parameters' });
        }

        if (!ownsEntity(req.user, entityType, entityId)) {
            console.warn(`[Payment] user ${req.user?.id} (${req.user?.role}) attempted to remove the saved card for ${entityType} ${entityId}`);
            return res.status(403).json({ error: 'Forbidden' });
        }

        const table = entityType === 'vendor' ? 'vendors' : 'tenants';
        const idCol = entityType === 'vendor' ? 'vendor_id' : 'tenant_id';

        await db.query(`
            UPDATE ${table}
            SET flw_card_token = NULL, card_last_four = NULL, card_expiry = NULL, auto_renew_enabled = FALSE
            WHERE ${idCol} = $1
        `, [entityId]);

        res.json({ message: 'Saved card removed' });
    } catch (err) {
        console.error('Error removing card:', err);
        res.status(500).json({ error: 'Failed to remove saved card' });
    }
};
