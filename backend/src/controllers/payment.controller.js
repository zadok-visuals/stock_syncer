const db = require('../db/pool');
const axios = require('axios');
const crypto = require('crypto');

exports.initiatePayment = async (req, res) => {
    try {
        const { entityId, entityType, amount, email, name } = req.body;
        
        if (!entityId || !entityType || !amount || !email) {
            return res.status(400).json({ error: 'Missing required parameters' });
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
            await handleSuccessfulPayment(tx_ref, data.id, data.amount);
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
            await handleSuccessfulPayment(payload.data.tx_ref, payload.data.id, payload.data.amount);
            res.status(200).end();
        } catch(err) {
            console.error('Webhook processing error:', err);
            res.status(500).end();
        }
    } else {
        res.status(200).end();
    }
};

async function handleSuccessfulPayment(tx_ref, flw_ref, amountPaid) {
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

    if (tx.entity_type === 'vendor') {
        await db.query(
            "UPDATE vendors SET last_payment_date = $1, next_billing_date = $2, status = 'active' WHERE vendor_id = $3",
            [now, nextMonth, tx.entity_id]
        );
    } else if (tx.entity_type === 'tenant') {
        await db.query(
            "UPDATE tenants SET last_payment_date = $1, next_billing_date = $2, subscription_status = 'active' WHERE tenant_id = $3",
            [now, nextMonth, tx.entity_id]
        );
    }
}
