const db = require('../db/pool');

exports.getStats = async (req, res) => {
    try {
        const { tenantId } = req.user;

        if (!tenantId) {
            return res.status(403).json({ error: 'Tenant ID is required' });
        }

        const productsQuery = await db.query('SELECT COUNT(*) FROM products WHERE tenant_id = $1', [tenantId]);
        const totalProducts = parseInt(productsQuery.rows[0].count, 10);

        const alertsQuery = await db.query("SELECT COUNT(*) FROM alerts WHERE tenant_id = $1 AND status = 'pending'", [tenantId]);
        const activeAlerts = parseInt(alertsQuery.rows[0].count, 10);

        const vendorsQuery = await db.query('SELECT COUNT(*) FROM vendor_tenants WHERE tenant_id = $1', [tenantId]);
        const totalVendors = parseInt(vendorsQuery.rows[0].count, 10);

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
            SELECT tenant_id, name, monthly_fee, next_billing_date, trial_ends_at,
                   subscription_status, billing_cycle, license_expires_at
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

/**
 * GET /dashboard/license-status
 * Returns days remaining until license expiry for the calling user
 * (SUPERMARKET_ADMIN reads from tenants, VENDOR reads from vendors)
 */
exports.getLicenseStatus = async (req, res) => {
    try {
        const { tenantId, vendorId, role } = req.user;

        let row;

        if (role === 'VENDOR' && vendorId) {
            const result = await db.query(
                'SELECT billing_cycle, license_expires_at, trial_ends_at, status AS account_status FROM vendors WHERE vendor_id = $1',
                [vendorId]
            );
            row = result.rows[0];
        } else if (tenantId) {
            const result = await db.query(
                'SELECT billing_cycle, license_expires_at, trial_ends_at, subscription_status AS account_status FROM tenants WHERE tenant_id = $1',
                [tenantId]
            );
            row = result.rows[0];
        } else {
            return res.status(403).json({ error: 'No tenant or vendor ID on token' });
        }

        if (!row) {
            return res.json({ daysRemaining: null, status: 'active', billing_cycle: 'monthly', license_expires_at: null });
        }

        const isTrial = row.account_status === 'trial';
        const expiryDate = isTrial ? row.trial_ends_at : row.license_expires_at;

        if (!expiryDate) {
            return res.json({ daysRemaining: null, status: row.account_status || 'active', billing_cycle: row.billing_cycle || 'monthly', license_expires_at: null });
        }

        const now = new Date();
        const expiry = new Date(expiryDate);
        const diffMs = expiry - now;
        const daysRemaining = Math.floor(diffMs / (1000 * 60 * 60 * 24));

        res.json({
            daysRemaining,
            status: row.account_status || 'active',
            billing_cycle: row.billing_cycle || 'monthly',
            license_expires_at: row.license_expires_at
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch license status' });
    }
};

/**
 * PUT /dashboard/billing-cycle
 * Lets a SUPERMARKET_ADMIN change their own billing cycle
 */
exports.updateBillingCycle = async (req, res) => {
    try {
        const { tenantId } = req.user;
        const { billing_cycle } = req.body;

        if (!tenantId) return res.status(403).json({ error: 'Tenant ID required' });
        if (!['monthly', 'yearly'].includes(billing_cycle)) {
            return res.status(400).json({ error: 'billing_cycle must be "monthly" or "yearly"' });
        }

        const fee = billing_cycle === 'yearly' ? 25000 : 3000;
        const expiryDate = new Date();
        expiryDate.setDate(expiryDate.getDate() + (billing_cycle === 'yearly' ? 365 : 30));

        await db.query(
            `UPDATE tenants
             SET billing_cycle      = $1,
                 monthly_fee        = $2,
                 license_expires_at = $3
             WHERE tenant_id = $4`,
            [billing_cycle, fee, expiryDate, tenantId]
        );

        res.json({ message: 'Billing cycle updated', billing_cycle, monthly_fee: fee, license_expires_at: expiryDate });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to update billing cycle' });
    }
};
