const db = require('../db/pool');
const { addLicensePeriod } = require('../config/pricing');
const { hasPaidForCurrentPeriod } = require('../services/subscription.service');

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
        const { status } = req.body;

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
        
        const query = `
            SELECT 
                v.monthly_fee, 
                v.next_billing_date, 
                v.total_products,
                v.tier_override,
                v.subscription_tier,
                v.billing_cycle,
                v.license_expires_at,
                COUNT(vt.tenant_id) as connected_supermarkets,
                (
                    SELECT MAX(p_count.c)
                    FROM vendor_tenants vtt
                    LEFT JOIN LATERAL (
                        SELECT COUNT(*) as c FROM products p 
                        WHERE p.vendor_id = v.vendor_id AND p.tenant_id = vtt.tenant_id AND p.active = TRUE
                    ) p_count ON TRUE
                    WHERE vtt.vendor_id = v.vendor_id AND vtt.status = 'active'
                ) as max_products_per_supermarket,
                -- Per-supermarket product counts, counted exactly as
                -- fn_calculate_vendor_fee counts them, so the UI can show why
                -- the charged fee is what it is.
                (
                    SELECT json_agg(json_build_object('name', tt.name, 'product_count', p_count.c)
                                    ORDER BY p_count.c DESC)
                    FROM vendor_tenants vtt
                    JOIN tenants tt ON tt.tenant_id = vtt.tenant_id
                    LEFT JOIN LATERAL (
                        SELECT COUNT(*) as c FROM products p
                        WHERE p.vendor_id = v.vendor_id AND p.tenant_id = vtt.tenant_id AND p.active = TRUE
                    ) p_count ON TRUE
                    WHERE vtt.vendor_id = v.vendor_id AND vtt.status = 'active'
                ) as per_supermarket
            FROM vendors v
            LEFT JOIN vendor_tenants vt ON v.vendor_id = vt.vendor_id AND vt.status = 'active'
            WHERE v.vendor_id = $1
            GROUP BY v.vendor_id
        `;
        const result = await db.query(query, [vendorId]);
        const vendorData = result.rows[0];

        // GROUP BY on a missing vendor returns no rows at all, so every field
        // access below used to throw a TypeError and surface as a 500.
        if (!vendorData) {
            return res.status(404).json({ message: 'Billing record not found' });
        }

        let displayTier = 'BASIC';
        if (vendorData.tier_override && vendorData.subscription_tier) {
            displayTier = vendorData.subscription_tier.toUpperCase();
        } else {
            const maxProducts = parseInt(vendorData.max_products_per_supermarket || 0, 10);
            if (maxProducts >= 11) displayTier = 'PREMIUM';
            else if (maxProducts >= 6) displayTier = 'STANDARD';
            else displayTier = 'BASIC';
        }

        // The fee is the SUM of a per-supermarket band, while the tier badge can
        // only show one band. Returning the breakdown lets the UI reconcile the
        // two: three BASIC connections cost 3 x 1500, not 1500.
        const bandFor = (count) => {
            if (count >= 11) return { tier: 'PREMIUM', monthly: 4500 };
            if (count >= 6) return { tier: 'STANDARD', monthly: 2500 };
            if (count >= 1) return { tier: 'BASIC', monthly: 1500 };
            return { tier: 'NONE', monthly: 0 };
        };
        const tierBreakdown = (vendorData.per_supermarket || []).map((r) => {
            const count = parseInt(r.product_count, 10) || 0;
            const band = bandFor(count);
            return { name: r.name, productCount: count, tier: band.tier, monthly: band.monthly };
        });

        res.json({
            connectedSupermarkets: parseInt(vendorData.connected_supermarkets, 10),
            totalProducts: parseInt(vendorData.total_products, 10),
            tierBreakdown,
            subscription: {
                tier: displayTier,
                amount: vendorData.monthly_fee,
                billing_date: vendorData.next_billing_date,
                is_override: vendorData.tier_override,
                billing_cycle: vendorData.billing_cycle || 'monthly',
                license_expires_at: vendorData.license_expires_at
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch billing' });
    }
};

/** Vendor updates their own billing cycle */
exports.updateBillingCycle = async (req, res) => {
    try {
        const { vendorId } = req.user;
        const { billing_cycle } = req.body;

        if (!['monthly', 'yearly'].includes(billing_cycle)) {
            return res.status(400).json({ error: 'billing_cycle must be "monthly" or "yearly"' });
        }

        // Fetch current state
        const result = await db.query(
            'SELECT billing_cycle, status, license_expires_at, pending_billing_cycle, email, company_name FROM vendors WHERE vendor_id = $1',
            [vendorId]
        );
        const vendor = result.rows[0];
        if (!vendor) return res.status(404).json({ error: 'Vendor not found' });

        const currentCycle = vendor.billing_cycle || 'monthly';
        const expiry = vendor.license_expires_at ? new Date(vendor.license_expires_at) : null;
        const daysRemaining = expiry ? Math.floor((expiry - new Date()) / (1000 * 60 * 60 * 24)) : -1;
        const isActivePlan = vendor.status === 'active' && daysRemaining > 0;

        // Cancelling a pending switch
        if (billing_cycle === currentCycle && vendor.pending_billing_cycle) {
            await db.query('UPDATE vendors SET pending_billing_cycle = NULL WHERE vendor_id = $1', [vendorId]);
            return res.json({ message: `Plan switch cancelled. You'll remain on ${currentCycle} billing.`, pending_cancelled: true });
        }

        if (billing_cycle === currentCycle) {
            return res.json({ message: 'Already on this billing cycle.' });
        }

        // Active plan — defer the switch
        if (isActivePlan) {
            await db.query('UPDATE vendors SET pending_billing_cycle = $1 WHERE vendor_id = $2', [billing_cycle, vendorId]);

            try {
                if (vendor.email) {
                    const { sendPlanSwitchRequestedEmail } = require('../services/email.service');
                    await sendPlanSwitchRequestedEmail(vendor.email, vendor.company_name, currentCycle, billing_cycle, expiry);
                }
            } catch (emailErr) {
                console.error('[VendorBillingCycle] Failed to send switch email:', emailErr.message);
            }

            return res.json({
                message: `You're currently on the ${currentCycle} plan until ${expiry.toLocaleDateString()}. Your switch to ${billing_cycle} will take effect automatically once your current plan ends.`,
                pending_billing_cycle: billing_cycle,
                effective_date: expiry
            });
        }

        // No active plan — a switch may be applied immediately, but only for
        // accounts entitled to one. Extending license_expires_at here used to
        // be unconditional, and this route is deliberately exempt from
        // requireActiveSubscription, so an expired vendor could grant
        // themselves a free 30- or 365-day renewal by toggling the cycle.
        const isTrial = vendor.status === 'trial';
        const hasPaid = isTrial
            ? false
            : await hasPaidForCurrentPeriod('vendor', vendorId, currentCycle);

        if (!isTrial && !hasPaid) {
            return res.status(402).json({
                message: 'An active subscription is required.',
                error: 'An active subscription is required.',
                code: 'SUBSCRIPTION_REQUIRED'
            });
        }

        await db.query('UPDATE vendors SET billing_cycle = $1 WHERE vendor_id = $2', [billing_cycle, vendorId]);

        const expiryDate = addLicensePeriod(billing_cycle);

        await db.query(`
            UPDATE vendors
            SET monthly_fee        = fn_calculate_vendor_fee(vendor_id),
                monthly_fee_auto   = fn_calculate_vendor_fee(vendor_id),
                license_expires_at = $1,
                pending_billing_cycle = NULL
            WHERE vendor_id = $2
        `, [expiryDate, vendorId]);

        const updated = await db.query(
            'SELECT billing_cycle, monthly_fee, license_expires_at FROM vendors WHERE vendor_id = $1',
            [vendorId]
        );

        res.json({ message: 'Billing cycle updated', ...updated.rows[0] });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to update billing cycle' });
    }
};
