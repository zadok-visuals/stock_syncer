const db = require('../db/pool');

exports.getStats = async (req, res) => {
    try {
        const { tenantId } = req.user;

        if (!tenantId) {
            return res.status(403).json({ error: 'Tenant ID is required' });
        }

        // Total products
        const productsQuery = await db.query('SELECT COUNT(*) FROM products WHERE tenant_id = $1', [tenantId]);
        const totalProducts = parseInt(productsQuery.rows[0].count, 10);

        // Active alerts
        const alertsQuery = await db.query("SELECT COUNT(*) FROM alerts WHERE tenant_id = $1 AND status = 'pending'", [tenantId]);
        const activeAlerts = parseInt(alertsQuery.rows[0].count, 10);

        // Connected vendors
        const vendorsQuery = await db.query('SELECT COUNT(*) FROM vendor_tenants WHERE tenant_id = $1', [tenantId]);
        const totalVendors = parseInt(vendorsQuery.rows[0].count, 10);

        // Stock health (using the v_stock_status view)
        const healthQuery = await db.query('SELECT status, COUNT(*) FROM v_stock_status WHERE tenant_id = $1 GROUP BY status', [tenantId]);
        
        const stockHealth = {
            OK: 0,
            Low: 0,
            Critical: 0,
            'Out of Stock': 0
        };

        healthQuery.rows.forEach(row => {
            stockHealth[row.status] = parseInt(row.count, 10);
        });

        res.json({
            totalProducts,
            activeAlerts,
            totalVendors,
            stockHealth
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch dashboard stats' });
    }
};

exports.getBilling = async (req, res) => {
    try {
        const { tenantId } = req.user;
        if (!tenantId) {
            return res.status(403).json({ error: 'Tenant ID is required' });
        }

        const query = `
            SELECT tenant_id, name, subscription_tier, monthly_fee, next_billing_date, trial_ends_at, subscription_status
            FROM tenants
            WHERE tenant_id = $1
        `;
        const result = await db.query(query, [tenantId]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Tenant not found' });
        }

        res.json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch billing info' });
    }
};
