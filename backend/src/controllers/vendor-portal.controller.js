const db = require('../db/pool');

exports.getStats = async (req, res) => {
    try {
        const { vendorId } = req.user;
        if (!vendorId) return res.status(403).json({ error: 'Vendor ID required' });

        const smQuery = await db.query('SELECT COUNT(*) FROM vendor_tenants WHERE vendor_id = $1', [vendorId]);
        const prodQuery = await db.query('SELECT COUNT(*) FROM products WHERE vendor_id = $1', [vendorId]);
        const alertQuery = await db.query("SELECT COUNT(*) FROM alerts WHERE vendor_id = $1 AND status = 'pending'", [vendorId]);

        res.json({
            totalSupermarkets: parseInt(smQuery.rows[0].count, 10),
            totalProducts: parseInt(prodQuery.rows[0].count, 10),
            activeAlerts: parseInt(alertQuery.rows[0].count, 10)
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch vendor stats' });
    }
};

exports.getStock = async (req, res) => {
    try {
        const { vendorId } = req.user;
        const query = `
            SELECT v.*, t.name as supermarket_name 
            FROM v_stock_status v
            JOIN tenants t ON v.tenant_id = t.tenant_id
            WHERE v.vendor_id = $1
            ORDER BY t.name ASC, v.product_name ASC
        `;
        const result = await db.query(query, [vendorId]);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch stock' });
    }
};

exports.getAlerts = async (req, res) => {
    try {
        const { vendorId } = req.user;
        const query = `
            SELECT a.*, p.name as product_name, p.threshold, t.name as supermarket_name, s.quantity as current_stock
            FROM alerts a
            JOIN products p ON a.product_id = p.product_id
            JOIN tenants t ON a.tenant_id = t.tenant_id
            LEFT JOIN stock_levels s ON a.product_id = s.product_id AND s.tenant_id = a.tenant_id
            WHERE a.vendor_id = $1
            ORDER BY a.triggered_at DESC
        `;
        const result = await db.query(query, [vendorId]);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch alerts' });
    }
};

exports.updateAlertStatus = async (req, res) => {
    try {
        const { vendorId } = req.user;
        const { alertId } = req.params;
        const { status } = req.body; // 'acknowledged', 'delivery_scheduled', 'delivered'

        await db.query(
            "UPDATE alerts SET status = $1, acknowledged_at = CURRENT_TIMESTAMP WHERE alert_id = $2 AND vendor_id = $3",
            [status, alertId, vendorId]
        );

        res.json({ message: 'Alert status updated successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to update alert' });
    }
};

exports.getBilling = async (req, res) => {
    try {
        const { vendorId } = req.user;
        
        // Count connections
        const smQuery = await db.query('SELECT COUNT(*) FROM vendor_tenants WHERE vendor_id = $1', [vendorId]);
        const count = parseInt(smQuery.rows[0].count, 10);
        
        // Determine tier
        let tier = 'Starter';
        let amount = 10000;
        if (count >= 4 && count <= 10) { tier = 'Growth'; amount = 25000; }
        else if (count >= 11 && count <= 25) { tier = 'Business'; amount = 50000; }
        else if (count >= 26) { tier = 'Enterprise'; amount = 100000; }

        // Get or Create subscription row
        let subRes = await db.query("SELECT * FROM subscriptions WHERE entity_type = 'vendor' AND entity_id = $1", [vendorId]);
        if (subRes.rows.length === 0) {
            const nextMonth = new Date();
            nextMonth.setMonth(nextMonth.getMonth() + 1);
            subRes = await db.query(
                "INSERT INTO subscriptions (entity_type, entity_id, tier, amount, billing_date) VALUES ('vendor', $1, $2, $3, $4) RETURNING *",
                [vendorId, tier.toLowerCase(), amount, nextMonth]
            );
        } else {
            // Auto upgrade logic could be here if count increased
            const currentSub = subRes.rows[0];
            if (currentSub.tier !== tier.toLowerCase()) {
                subRes = await db.query(
                    "UPDATE subscriptions SET tier = $1, amount = $2 WHERE sub_id = $3 RETURNING *",
                    [tier.toLowerCase(), amount, currentSub.sub_id]
                );
            }
        }

        res.json({
            connectedSupermarkets: count,
            subscription: subRes.rows[0]
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch billing' });
    }
};
