const db = require('../db/pool');

const requireActiveSubscription = async (req, res, next) => {
    try {
        const { role, tenantId, vendorId } = req.user;

        if (role === 'SUPERMARKET_ADMIN' || role === 'SUPERMARKET_STAFF') {
            if (!tenantId) {
                return res.status(400).json({ error: 'No tenant ID found in token' });
            }
            
            const tenantCheck = await db.query(
                'SELECT subscription_status FROM tenants WHERE tenant_id = $1',
                [tenantId]
            );
            
            if (tenantCheck.rows.length === 0) {
                return res.status(404).json({ error: 'Tenant not found' });
            }

            const status = tenantCheck.rows[0].subscription_status;
            
            if (status === 'read_only') {
                return res.status(403).json({ 
                    error: 'Subscription expired. Please renew to continue.',
                    code: 'SUBSCRIPTION_EXPIRED'
                });
            }

            if (status === 'suspended') {
                return res.status(403).json({ 
                    error: 'Your account has been suspended. Please contact support.',
                    code: 'ACCOUNT_SUSPENDED'
                });
            }
        } 
        else if (role === 'VENDOR') {
            if (!vendorId) {
                return res.status(400).json({ error: 'No vendor ID found in token' });
            }
            
            const vendorCheck = await db.query(
                'SELECT status FROM vendors WHERE vendor_id = $1',
                [vendorId]
            );
            
            if (vendorCheck.rows.length === 0) {
                return res.status(404).json({ error: 'Vendor not found' });
            }

            const status = vendorCheck.rows[0].status;
            
            if (status === 'read_only') {
                return res.status(403).json({ 
                    error: 'License expired. Please renew to continue.',
                    code: 'LICENSE_EXPIRED'
                });
            }

            if (status === 'suspended') {
                return res.status(403).json({ 
                    error: 'Your account has been suspended. Please contact support.',
                    code: 'ACCOUNT_SUSPENDED'
                });
            }
        }

        // If SUPER_ADMIN or status is active/trial, proceed
        next();
    } catch (err) {
        console.error('Error in requireActiveSubscription middleware:', err);
        res.status(500).json({ error: 'Internal server error while verifying subscription status' });
    }
};

module.exports = { requireActiveSubscription };
