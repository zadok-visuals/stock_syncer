const db = require('../db/pool');

exports.getBillingSummary = async (req, res) => {
    try {
        // Tenants query
        const tenantsQuery = `
            SELECT 
                t.tenant_id, 
                t.name, 
                t.subscription_status, 
                t.monthly_fee, 
                t.last_payment_date, 
                t.next_billing_date, 
                t.trial_ends_at, 
                t.created_at,
                u.email as admin_email
            FROM tenants t
            LEFT JOIN users u ON u.tenant_id = t.tenant_id AND u.role = 'SUPERMARKET_ADMIN'
        `;
        const tenantsRes = await db.query(tenantsQuery);
        
        // Vendors query
        const vendorsQuery = `
            SELECT 
                v.vendor_id, 
                v.company_name, 
                v.email, 
                v.subscription_tier, 
                v.status, 
                v.monthly_fee, 
                v.last_payment_date, 
                v.next_billing_date, 
                v.tier_override_note,
                COUNT(vt.tenant_id) as connected_supermarkets
            FROM vendors v
            LEFT JOIN vendor_tenants vt ON v.vendor_id = vt.vendor_id
            GROUP BY v.vendor_id
        `;
        const vendorsRes = await db.query(vendorsQuery);

        const tenants = tenantsRes.rows;
        const vendors = vendorsRes.rows;

        // Overdue calculation (7 days grace period)
        const now = new Date();
        const gracePeriodDays = 7;

        const isOverdue = (nextBilling) => {
            if (!nextBilling) return false;
            const dueDate = new Date(nextBilling);
            const cutoffDate = new Date(dueDate);
            cutoffDate.setDate(cutoffDate.getDate() + gracePeriodDays);
            return now > cutoffDate;
        };

        let totalTenantMRR = 0;
        let activeTenants = 0;
        let trialTenants = 0;
        let overdueTenants = 0;

        tenants.forEach(t => {
            if (t.subscription_status === 'active') activeTenants++;
            if (t.trial_ends_at && new Date(t.trial_ends_at) > now) trialTenants++;
            if (t.subscription_status === 'active') totalTenantMRR += parseFloat(t.monthly_fee || 0);
            if (isOverdue(t.next_billing_date)) overdueTenants++;
        });

        let totalVendorMRR = 0;
        let activeVendors = 0;
        let overdueVendors = 0;

        vendors.forEach(v => {
            if (v.status === 'active') activeVendors++;
            if (v.status === 'active') totalVendorMRR += parseFloat(v.monthly_fee || 0);
            if (isOverdue(v.next_billing_date)) overdueVendors++;
        });

        res.json({
            summary: {
                totalMRR: totalTenantMRR + totalVendorMRR,
                tenantMRR: totalTenantMRR,
                vendorMRR: totalVendorMRR,
                activeTenants,
                trialTenants,
                overdueTenants,
                activeVendors,
                overdueVendors,
                totalOverdue: overdueTenants + overdueVendors
            },
            tenants,
            vendors
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch billing summary' });
    }
};

exports.updateTenantFee = async (req, res) => {
    try {
        const { tenantId } = req.params;
        const { fee } = req.body;
        await db.query('UPDATE tenants SET monthly_fee = $1 WHERE tenant_id = $2', [fee, tenantId]);
        res.json({ message: 'Fee updated successfully' });
    } catch (err) {
        res.status(500).json({ error: 'Failed to update fee' });
    }
};

exports.markTenantPaid = async (req, res) => {
    try {
        const { tenantId } = req.params;
        const now = new Date();
        const nextMonth = new Date(now);
        nextMonth.setMonth(nextMonth.getMonth() + 1);
        
        await db.query(
            'UPDATE tenants SET last_payment_date = $1, next_billing_date = $2 WHERE tenant_id = $3', 
            [now, nextMonth, tenantId]
        );
        res.json({ message: 'Marked as paid' });
    } catch (err) {
        res.status(500).json({ error: 'Failed to mark as paid' });
    }
};

exports.setTenantTrial = async (req, res) => {
    try {
        const { tenantId } = req.params;
        const { trialEndDate } = req.body;
        await db.query(
            "UPDATE tenants SET trial_ends_at = $1, subscription_status = 'active' WHERE tenant_id = $2", 
            [trialEndDate, tenantId]
        );
        res.json({ message: 'Trial applied' });
    } catch (err) {
        res.status(500).json({ error: 'Failed to set trial' });
    }
};

exports.updateTenantStatus = async (req, res) => {
    try {
        const { tenantId } = req.params;
        const { status } = req.body; // 'active' or 'suspended'
        await db.query('UPDATE tenants SET subscription_status = $1 WHERE tenant_id = $2', [status, tenantId]);
        res.json({ message: `Tenant status updated to ${status}` });
    } catch (err) {
        res.status(500).json({ error: 'Failed to update status' });
    }
};

exports.markVendorPaid = async (req, res) => {
    try {
        const { vendorId } = req.params;
        const now = new Date();
        const nextMonth = new Date(now);
        nextMonth.setMonth(nextMonth.getMonth() + 1);
        
        await db.query(
            'UPDATE vendors SET last_payment_date = $1, next_billing_date = $2 WHERE vendor_id = $3', 
            [now, nextMonth, vendorId]
        );
        res.json({ message: 'Marked as paid' });
    } catch (err) {
        res.status(500).json({ error: 'Failed to mark as paid' });
    }
};

exports.updateVendorStatus = async (req, res) => {
    try {
        const { vendorId } = req.params;
        const { status } = req.body; // 'active' or 'suspended'
        await db.query('UPDATE vendors SET status = $1 WHERE vendor_id = $2', [status, vendorId]);
        res.json({ message: `Vendor status updated to ${status}` });
    } catch (err) {
        res.status(500).json({ error: 'Failed to update status' });
    }
};

exports.overrideVendorTier = async (req, res) => {
    try {
        const { vendorId } = req.params;
        const { tier, fee, note } = req.body;
        await db.query(
            'UPDATE vendors SET subscription_tier = $1, monthly_fee = $2, tier_override_note = $3 WHERE vendor_id = $4', 
            [tier, fee, note, vendorId]
        );
        res.json({ message: 'Vendor tier overridden' });
    } catch (err) {
        res.status(500).json({ error: 'Failed to override tier' });
    }
};

// Auto tier calculation for vendors - can be called via a cron job or webhook
exports.recalculateVendorTiers = async () => {
    try {
        const vendorsRes = await db.query(`
            SELECT v.vendor_id, COUNT(vt.tenant_id) as count
            FROM vendors v
            LEFT JOIN vendor_tenants vt ON v.vendor_id = vt.vendor_id
            WHERE v.tier_override_note IS NULL OR v.tier_override_note = ''
            GROUP BY v.vendor_id
        `);
        
        for (let row of vendorsRes.rows) {
            let count = parseInt(row.count, 10);
            let tier = 'starter';
            let fee = 10000;
            
            if (count >= 4 && count <= 10) {
                tier = 'growth';
                fee = 25000;
            } else if (count >= 11 && count <= 25) {
                tier = 'business';
                fee = 50000;
            } else if (count > 25) {
                tier = 'enterprise';
                fee = 100000;
            }
            
            await db.query(
                'UPDATE vendors SET subscription_tier = $1, monthly_fee = $2 WHERE vendor_id = $3',
                [tier, fee, row.vendor_id]
            );
        }
    } catch (err) {
        console.error("Tier recalculation failed", err);
    }
};
