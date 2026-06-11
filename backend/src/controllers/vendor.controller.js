const db = require('../db/pool');

exports.getVendors = async (req, res) => {
    try {
        const { tenantId } = req.user;
        
        const query = `
            SELECT v.*, vt.status as link_status, 
                   (SELECT COUNT(*) FROM products p WHERE p.vendor_id = v.vendor_id AND p.tenant_id = $1) as products_count
            FROM vendors v
            JOIN vendor_tenants vt ON v.vendor_id = vt.vendor_id
            WHERE vt.tenant_id = $1
        `;
        
        const result = await db.query(query, [tenantId]);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch vendors' });
    }
};

exports.addVendor = async (req, res) => {
    try {
        const { tenantId } = req.user;
        const { company_name, contact_name, email, phone } = req.body;

        await db.query('BEGIN');

        // 1. Create vendor
        const vendorResult = await db.query(
            'INSERT INTO vendors (company_name, contact_name, email, phone) VALUES ($1, $2, $3, $4) RETURNING vendor_id',
            [company_name, contact_name, email, phone]
        );
        const vendorId = vendorResult.rows[0].vendor_id;

        // 2. Link to tenant
        await db.query(
            'INSERT INTO vendor_tenants (vendor_id, tenant_id) VALUES ($1, $2)',
            [vendorId, tenantId]
        );

        const crypto = require('crypto');
        const { queueInvitationEmail } = require('../jobs/email.queue');
        
        const token = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + 72); // 72 hours

        await db.query(
            'INSERT INTO invitations (token, email, role, tenant_id, expires_at, name) VALUES ($1, $2, $3, $4, $5, $6)',
            [token, email, 'VENDOR', tenantId, expiresAt, contact_name]
        );

        // Get tenant name for email
        const tenantRes = await db.query('SELECT name FROM tenants WHERE tenant_id = $1', [tenantId]);
        const tenantName = tenantRes.rows[0].name;

        await queueInvitationEmail(email, 'VENDOR', token, tenantName);

        await db.query('COMMIT');
        res.status(201).json({ message: 'Vendor added and invited successfully' });
    } catch (err) {
        await db.query('ROLLBACK');
        console.error(err);
        res.status(500).json({ error: 'Failed to add vendor' });
    }
};

exports.resendInvite = async (req, res) => {
    try {
        const { tenantId } = req.user;
        const { vendorId } = req.params;

        // Verify vendor belongs to tenant
        const vendorCheck = await db.query(
            'SELECT v.email FROM vendors v JOIN vendor_tenants vt ON v.vendor_id = vt.vendor_id WHERE v.vendor_id = $1 AND vt.tenant_id = $2',
            [vendorId, tenantId]
        );
        if (vendorCheck.rows.length === 0) return res.status(404).json({ error: 'Vendor not found' });
        
        const email = vendorCheck.rows[0].email;

        const crypto = require('crypto');
        const { queueInvitationEmail } = require('../jobs/email.queue');
        
        const token = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + 72);

        // Invalidate old tokens
        await db.query("UPDATE invitations SET used = TRUE WHERE email = $1 AND role = 'VENDOR'", [email]);

        await db.query(
            'INSERT INTO invitations (token, email, role, tenant_id, expires_at) VALUES ($1, $2, $3, $4, $5)',
            [token, email, 'VENDOR', tenantId, expiresAt]
        );

        const tenantRes = await db.query('SELECT name FROM tenants WHERE tenant_id = $1', [tenantId]);
        await queueInvitationEmail(email, 'VENDOR', token, tenantRes.rows[0].name);

        res.json({ message: 'Invitation resent successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to resend invite' });
    }
};

exports.suspendVendor = async (req, res) => {
    try {
        const { tenantId } = req.user;
        const { vendorId } = req.params;

        await db.query(
            "UPDATE vendor_tenants SET status = 'suspended' WHERE vendor_id = $1 AND tenant_id = $2",
            [vendorId, tenantId]
        );

        res.json({ message: 'Vendor suspended successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to suspend vendor' });
    }
};
