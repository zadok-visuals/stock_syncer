const db = require('../db/pool');
const { sendTierUpdateEmail } = require('../services/email.service');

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
                v.monthly_fee_auto,
                v.total_products,
                v.last_payment_date, 
                v.next_billing_date, 
                v.tier_override,
                v.tier_override_note,
                COUNT(vt.tenant_id) as connected_supermarkets,
                ARRAY_AGG(t.name) as connected_supermarket_names,
                (
                    SELECT json_agg(json_build_object('name', tt.name, 'count', p_count.c))
                    FROM vendor_tenants vtt
                    JOIN tenants tt ON vtt.tenant_id = tt.tenant_id
                    LEFT JOIN LATERAL (
                        SELECT COUNT(*) as c FROM products p 
                        WHERE p.vendor_id = v.vendor_id AND p.tenant_id = vtt.tenant_id AND p.active = TRUE
                    ) p_count ON TRUE
                    WHERE vtt.vendor_id = v.vendor_id AND vtt.status = 'active'
                ) as products_per_supermarket
            FROM vendors v
            LEFT JOIN vendor_tenants vt ON v.vendor_id = vt.vendor_id AND vt.status = 'active'
            LEFT JOIN tenants t ON vt.tenant_id = t.tenant_id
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
            let isOverdueStatus = false;
            if (isOverdue(t.next_billing_date) && t.subscription_status !== 'suspended') {
                isOverdueStatus = true;
                overdueTenants++;
                t.is_overdue = true; // flag for frontend
            }
            if (t.subscription_status === 'active' || isOverdueStatus) activeTenants++;
            if (t.trial_ends_at && new Date(t.trial_ends_at) > now) trialTenants++;
            if (t.subscription_status === 'active' || isOverdueStatus) totalTenantMRR += parseFloat(t.monthly_fee || 0);
        });

        let totalVendorMRR = 0;
        let activeVendors = 0;
        let overdueVendors = 0;

        vendors.forEach(v => {
            let isOverdueStatus = false;
            if (isOverdue(v.next_billing_date) && v.status !== 'read_only' && v.status !== 'suspended') {
                isOverdueStatus = true;
                overdueVendors++;
                v.is_overdue = true; // flag for frontend
            }
            if (v.status === 'active' || isOverdueStatus) activeVendors++;
            if (v.status === 'active' || isOverdueStatus) totalVendorMRR += parseFloat(v.monthly_fee || 0);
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

exports.updateTenantBillingDate = async (req, res) => {
    try {
        const { tenantId } = req.params;
        const { date } = req.body;
        await db.query('UPDATE tenants SET next_billing_date = $1 WHERE tenant_id = $2', [date, tenantId]);
        res.json({ message: 'Billing date updated' });
    } catch (err) {
        res.status(500).json({ error: 'Failed to update billing date' });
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

exports.updateVendorBillingDate = async (req, res) => {
    try {
        const { vendorId } = req.params;
        const { date } = req.body;
        await db.query('UPDATE vendors SET next_billing_date = $1 WHERE vendor_id = $2', [date, vendorId]);
        res.json({ message: 'Billing date updated' });
    } catch (err) {
        res.status(500).json({ error: 'Failed to update billing date' });
    }
};

exports.overrideVendorTier = async (req, res) => {
    try {
        const { vendorId } = req.params;
        const { tier, fee, note } = req.body;
        
        // Handle clear override
        if (!tier) {
            await db.query(
                'UPDATE vendors SET tier_override = FALSE, tier_override_note = NULL WHERE vendor_id = $1',
                [vendorId]
            );
            // After clearing override, recalculate tier based on active connections
            await exports.recalculateVendorTiers(vendorId);
            return res.json({ message: 'Vendor tier override cleared' });
        }

        await db.query(
            'UPDATE vendors SET subscription_tier = $1, monthly_fee = $2, tier_override = TRUE, tier_override_note = $3 WHERE vendor_id = $4', 
            [tier, fee, note, vendorId]
        );
        res.json({ message: 'Vendor tier overridden' });
    } catch (err) {
        res.status(500).json({ error: 'Failed to override tier' });
    }
};

// Auto tier calculation for vendors - can be called via a cron job or webhook
exports.recalculateVendorTiers = async (specificVendorId = null) => {
    try {
        let queryStr = `
            SELECT v.vendor_id, v.company_name, v.email, v.subscription_tier, v.monthly_fee
            FROM vendors v
            WHERE v.tier_override = FALSE
        `;
        const queryParams = [];

        if (specificVendorId) {
            queryStr += ` AND v.vendor_id = $1`;
            queryParams.push(specificVendorId);
        }

        const vendorsRes = await db.query(queryStr, queryParams);
        
        for (let row of vendorsRes.rows) {
            // Update monthly_fee_auto, monthly_fee, and total_products
            await db.query(`
                UPDATE vendors
                SET 
                    monthly_fee_auto = fn_calculate_vendor_fee(vendor_id),
                    monthly_fee = fn_calculate_vendor_fee(vendor_id),
                    total_products = (
                        SELECT COUNT(p.product_id)
                        FROM vendor_tenants vt
                        LEFT JOIN products p ON p.vendor_id = vt.vendor_id AND p.tenant_id = vt.tenant_id AND p.active = TRUE
                        WHERE vt.vendor_id = vendors.vendor_id AND vt.status = 'active'
                    )
                WHERE vendor_id = $1
            `, [row.vendor_id]);
        }
    } catch (err) {
        console.error("Tier recalculation failed", err);
    }
};
