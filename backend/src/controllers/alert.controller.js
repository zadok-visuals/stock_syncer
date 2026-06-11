const db = require('../db/pool');

exports.getAlerts = async (req, res) => {
    try {
        const { tenantId } = req.user;
        const { vendorId } = req.query; // optional filter
        
        let query = `
            SELECT a.*, p.name as product_name, p.threshold, v.company_name as vendor_name, s.quantity as current_stock
            FROM alerts a
            JOIN products p ON a.product_id = p.product_id
            JOIN vendors v ON a.vendor_id = v.vendor_id
            LEFT JOIN stock_levels s ON a.product_id = s.product_id AND s.tenant_id = a.tenant_id
            WHERE a.tenant_id = $1
        `;
        const params = [tenantId];

        if (vendorId) {
            params.push(vendorId);
            query += ` AND a.vendor_id = $2`;
        }

        query += ` ORDER BY a.triggered_at DESC`;
        
        const result = await db.query(query, params);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch alerts' });
    }
};
