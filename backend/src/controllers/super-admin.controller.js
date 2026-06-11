const db = require('../db/pool');
const crypto = require('crypto');

exports.getTenants = async (req, res) => {
    try {
        const query = `
            SELECT t.*, 
                (SELECT COUNT(*) FROM vendor_tenants vt WHERE vt.tenant_id = t.tenant_id) as vendor_count,
                (SELECT COUNT(*) FROM products p WHERE p.tenant_id = t.tenant_id) as product_count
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
    try {
        const { name, address, admin_name, admin_email } = req.body;

        await db.query('BEGIN');

        // Create tenant
        const tRes = await db.query(
            "INSERT INTO tenants (name, address) VALUES ($1, $2) RETURNING tenant_id",
            [name, address]
        );
        const tenantId = tRes.rows[0].tenant_id;

        // Create admin user
        const resetToken = crypto.randomBytes(32).toString('hex');
        const resetTokenExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);
        
        await db.query(
            "INSERT INTO users (tenant_id, name, email, role, password, reset_token, reset_token_expiry) VALUES ($1, $2, $3, 'SUPERMARKET_ADMIN', 'INVITED_NO_PASS', $4, $5)",
            [tenantId, admin_name, admin_email, resetToken, resetTokenExpiry]
        );

        // MOCK EMAIL SENDING
        const inviteLink = `http://localhost:5173/reset-password?token=${resetToken}`;
        console.log(`\n========================================`);
        console.log(`MOCK EMAIL: Supermarket Admin Invite to ${admin_email}`);
        console.log(`Hello ${admin_name},`);
        console.log(`Your supermarket tenant account for "${name}" has been created on StockSync.`);
        console.log(`Please set your password here to login: ${inviteLink}`);
        console.log(`========================================\n`);

        await db.query('COMMIT');
        res.status(201).json({ message: 'Tenant created and invited successfully' });
    } catch (err) {
        await db.query('ROLLBACK');
        console.error(err);
        res.status(500).json({ error: 'Failed to create tenant' });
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
        const nextMonth = new Date();
        nextMonth.setDate(nextMonth.getDate() + 14);

        await db.query(`
            INSERT INTO subscriptions (entity_type, entity_id, tier, amount, billing_date, status) 
            VALUES ('tenant', $1, 'free', 0.00, $2, 'active')
            ON CONFLICT (sub_id) DO UPDATE SET billing_date = $2, tier = 'free'
        `, [tenantId, nextMonth]); // ON CONFLICT isn't fully accurate here unless we do ON CONFLICT ON entity_id but we don't have a unique constraint. 
        // Better way: Delete existing and insert new
        
        await db.query("DELETE FROM subscriptions WHERE entity_type = 'tenant' AND entity_id = $1", [tenantId]);
        await db.query(
            "INSERT INTO subscriptions (entity_type, entity_id, tier, amount, billing_date, status) VALUES ('tenant', $1, 'free', 0.00, $2, 'active')",
            [tenantId, nextMonth]
        );

        await db.query("UPDATE tenants SET subscription_status = 'active' WHERE tenant_id = $1", [tenantId]);

        res.json({ message: '14-day Free trial applied successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to apply free trial' });
    }
};
