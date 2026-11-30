const db = require('../db/pool');
const crypto = require('crypto');

exports.getTenants = async (req, res) => {
    try {
        // Count the same rows billing counts, so the Vendors and Products
        // columns on the Super Admin tenant list reconcile with the fees on
        // the billing page. Unfiltered, vendor_count included invited,
        // pending_invite and suspended links, and product_count included
        // deactivated products — neither of which is billed.
        //
        // The tenant list itself is deliberately unfiltered: a Super Admin
        // needs to see suspended and read_only tenants in order to manage
        // them. (There is also no 'cancelled' state to exclude —
        // account_status is active | suspended | locked | read_only | trial.)
        const query = `
            SELECT t.*,
                (SELECT COUNT(*) FROM vendor_tenants vt
                  WHERE vt.tenant_id = t.tenant_id
                    AND vt.status = 'active') as vendor_count,
                (SELECT COUNT(*) FROM products p
                  WHERE p.tenant_id = t.tenant_id
                    AND p.active = TRUE) as product_count
            FROM tenants t
            ORDER BY t.created_at DESC
        `;
        const result = await db.query(query);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch tenants' });
    }
};

exports.createTenant = async (req, res) => {
    let client;
    try {
        client = await db.getClient();
        const { name, address, admin_name, admin_email } = req.body;

        await client.query('BEGIN');

        // Create tenant
        const tRes = await client.query(
            "INSERT INTO tenants (name, address, subscription_status, trial_ends_at, license_expires_at) VALUES ($1, $2, 'trial', NOW() + INTERVAL '14 days', NOW() + INTERVAL '14 days') RETURNING tenant_id",
            [name, address]
        );
        const tenantId = tRes.rows[0].tenant_id;

        const { queueInvitationEmail } = require('../jobs/email.queue');

        // Create secure invitation token
        const token = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + 72);

        await client.query(
            'INSERT INTO invitations (token, email, role, tenant_id, expires_at, name) VALUES ($1, $2, $3, $4, $5, $6)',
            [token, admin_email, 'SUPERMARKET_ADMIN', tenantId, expiresAt, admin_name]
        );

        // Send real email via Resend
        await queueInvitationEmail(admin_email, 'SUPERMARKET_ADMIN', token, name);

        await client.query('COMMIT');
        res.status(201).json({ message: 'Tenant created and invited successfully' });
    } catch (err) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        console.error(err);
        res.status(500).json({ error: 'Failed to create tenant' });
    } finally {
        if (client) client.release();
    }
};

exports.createAdmin = async (req, res) => {
    try {
        const { name, email, password } = req.body;
        const bcrypt = require('bcrypt');
        
        const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
        if (!passwordRegex.test(password)) {
            return res.status(400).json({ error: 'Password must be at least 8 characters long, contain mixed case and at least one number.' });
        }

        const userCheck = await db.query('SELECT id FROM users WHERE email = $1', [email]);
        if (userCheck.rows.length > 0) {
            return res.status(400).json({ error: 'Email already in use.' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        await db.query(
            "INSERT INTO users (name, email, password, role) VALUES ($1, $2, $3, 'SUPER_ADMIN')",
            [name, email, hashedPassword]
        );

        res.status(201).json({ message: 'Super Admin created successfully.' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to create Super Admin.' });
    }
};

exports.deactivateTenant = async (req, res) => {
    try {
        await db.query("UPDATE tenants SET subscription_status = 'suspended' WHERE tenant_id = $1", [req.params.tenantId]);
        res.json({ message: 'Tenant deactivated successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to deactivate tenant' });
    }
};

exports.activateTenant = async (req, res) => {
    try {
        await db.query("UPDATE tenants SET subscription_status = 'active' WHERE tenant_id = $1", [req.params.tenantId]);
        res.json({ message: 'Tenant activated successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to activate tenant' });
    }
};

exports.applyFreeTrial = async (req, res) => {
    try {
        const { tenantId } = req.params;
        
        // 14 day trial
        const trialEnds = new Date();
        trialEnds.setDate(trialEnds.getDate() + 14);

        // Replace any existing subscription row for this tenant. The previous
        // version inserted a row, deleted every row for the tenant (including
        // the one it had just written), then inserted again — three statements
        // to achieve one.
        await db.query("DELETE FROM subscriptions WHERE entity_type = 'tenant' AND entity_id = $1", [tenantId]);
        await db.query(
            "INSERT INTO subscriptions (entity_type, entity_id, tier, amount, billing_date, status) VALUES ('tenant', $1, 'free', 0.00, $2, 'active')",
            [tenantId, trialEnds]
        );

        // Set the trial status AND its end dates. Previously only
        // subscription_status was written, leaving trial_ends_at and
        // license_expires_at NULL — and the nightly job selects only tenants
        // where one of those is non-null, so a "14-day trial" was never
        // checked again and became permanent free access.
        await db.query(
            `UPDATE tenants
             SET subscription_status = 'trial',
                 trial_ends_at       = $1,
                 license_expires_at  = $1
             WHERE tenant_id = $2`,
            [trialEnds, tenantId]
        );

        res.json({ message: '14-day Free trial applied successfully', trial_ends_at: trialEnds });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to apply free trial' });
    }
};
