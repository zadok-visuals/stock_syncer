const db = require('../db/pool');
const axios = require('axios');
const crypto = require('crypto');

exports.initiatePayment = async (req, res) => {
    try {
        const { entityId, entityType, amount, email, name } = req.body;
        
        if (!entityId || !entityType || !amount || !email) {
            return res.status(400).json({ error: 'Missing required parameters' });
        }

        // Duplicate Payment Guard
        let entityData = null;
        if (entityType === 'tenant') {
            const result = await db.query("SELECT subscription_status as status, license_expires_at FROM tenants WHERE tenant_id = $1", [entityId]);
            entityData = result.rows[0];
        } else if (entityType === 'vendor') {
            const result = await db.query("SELECT status, license_expires_at FROM vendors WHERE vendor_id = $1", [entityId]);
            entityData = result.rows[0];
        }

        if (entityData && entityData.status === 'active' && entityData.license_expires_at) {
            const expiry = new Date(entityData.license_expires_at);
            const now = new Date();
            const daysRemaining = Math.floor((expiry - now) / (1000 * 60 * 60 * 24));
            
            if (daysRemaining > 7) {
                return res.status(400).json({ 
                    error: `You already have an active plan running until ${expiry.toLocaleDateString()}. Renewal will be available closer to your expiry date.` 
                });
            }
        }

        const tx_ref = `tx-${entityType}-${entityId}-${Date.now()}`;

        await db.query(
            "INSERT INTO transactions (tx_ref, entity_type, entity_id, amount, status) VALUES ($1, $2, $3, $4, 'pending')",
            [tx_ref, entityType, entityId, amount]
        );

        res.json({ tx_ref });
    } catch (err) {
        console.error('Error initiating payment:', err);
        require('fs').appendFileSync('error.log', new Date().toISOString() + ' initiate error: ' + err.stack + '\n');
        res.status(500).json({ error: 'Failed to initiate payment: ' + err.message });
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
            // Success
            await handleSuccessfulPayment(tx_ref, data.id, data.amount, data.card);
            return res.json({ message: 'Payment verified successfully' });
        } else {
            await db.query("UPDATE transactions SET status = 'failed', flw_ref = $1, updated_at = CURRENT_TIMESTAMP WHERE tx_ref = $2", [data.id, tx_ref]);
            return res.status(400).json({ error: 'Payment verification failed' });
        }
    } catch (err) {
        console.error('Error verifying payment:', err.response?.data || err.message);
        res.status(500).json({ error: 'Failed to verify payment' });
    }
};

exports.webhook = async (req, res) => {
    // Flutterwave sends a secret hash in the headers
    const secretHash = process.env.FLW_ENCRYPTION_KEY;
    const signature = req.headers['verif-hash'];

    if (!signature || signature !== secretHash) {
        // This request isn't from Flutterwave; discard
        return res.status(401).end();
    }

    const payload = req.body;
    
    // Check if it's a successful payment
    if (payload.event === 'charge.completed' && payload.data.status === 'successful') {
        try {
            await handleSuccessfulPayment(payload.data.tx_ref, payload.data.id, payload.data.amount, payload.data.card);
            res.status(200).end();
        } catch(err) {
            console.error('Webhook processing error:', err);
            res.status(500).end();
        }
    } else {
        res.status(200).end();
    }
};

async function handleSuccessfulPayment(tx_ref, flw_ref, amountPaid, cardData) {
    const txCheck = await db.query("SELECT * FROM transactions WHERE tx_ref = $1 AND status = 'pending'", [tx_ref]);
    if (txCheck.rows.length === 0) return; // Already processed or not found

    const tx = txCheck.rows[0];

    // Mark as successful
    await db.query(
        "UPDATE transactions SET status = 'successful', flw_ref = $1, updated_at = CURRENT_TIMESTAMP WHERE transaction_id = $2",
        [flw_ref, tx.transaction_id]
    );

    const now = new Date();
    const nextMonth = new Date(now);
    nextMonth.setMonth(nextMonth.getMonth() + 1);

    const { entity_type, entity_id } = tx;

    // Build the set clauses for the card (only save if valid token is present and not already saved)
    let cardUpdate = "";
    let cardValues = [];
    let vc = 3; // Value counter starting after standard update parameters
    
    if (cardData && cardData.token) {
        cardUpdate = `, flw_card_token = $${vc}, card_last_four = $${vc+1}, card_expiry = $${vc+2}`;
        cardValues = [cardData.token, cardData.last_4digits, cardData.expiry];
    }

    if (entity_type === 'vendor') {
        const query = `UPDATE vendors SET last_payment_date = $1, next_billing_date = $2, status = 'active' ${cardUpdate} WHERE vendor_id = $3 AND (flw_card_token IS NULL OR flw_card_token = '')`;
        const queryUpdateNoCard = `UPDATE vendors SET last_payment_date = $1, next_billing_date = $2, status = 'active' WHERE vendor_id = $3`;
        
        if (cardUpdate.length > 0) {
            const res = await db.query(query, [now, nextMonth, entity_id, ...cardValues]);
            if (res.rowCount === 0) {
                 await db.query(queryUpdateNoCard, [now, nextMonth, entity_id]);
            }
        } else {
            await db.query(queryUpdateNoCard, [now, nextMonth, entity_id]);
        }
    } else if (entity_type === 'tenant') {
        const query = `UPDATE tenants SET last_payment_date = $1, next_billing_date = $2, subscription_status = 'active' ${cardUpdate} WHERE tenant_id = $3 AND (flw_card_token IS NULL OR flw_card_token = '')`;
        const queryUpdateNoCard = `UPDATE tenants SET last_payment_date = $1, next_billing_date = $2, subscription_status = 'active' WHERE tenant_id = $3`;
        
        if (cardUpdate.length > 0) {
            const res = await db.query(query, [now, nextMonth, entity_id, ...cardValues]);
            if (res.rowCount === 0) {
                 await db.query(queryUpdateNoCard, [now, nextMonth, entity_id]);
            }
        } else {
            await db.query(queryUpdateNoCard, [now, nextMonth, entity_id]);
        }
    }
}

// ─── Auto-Renew Endpoints ───────────────────────────────────────────────────

exports.toggleAutoRenew = async (req, res) => {
    try {
        const { entityId, entityType, enabled } = req.body;
        
        if (!entityId || !entityType || typeof enabled !== 'boolean') {
            return res.status(400).json({ error: 'Missing parameters' });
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
