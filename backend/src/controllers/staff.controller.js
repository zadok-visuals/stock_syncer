const db = require('../db/pool');
const crypto = require('crypto');

exports.getStaff = async (req, res) => {
    try {
        const { tenantId } = req.user;
        
        const query = `
            SELECT 
                id as user_id, 
                name, 
                email, 
                role, 
                COALESCE(status::text, 'active') as status,
                last_login, 
                created_at, 
                false as is_pending 
            FROM users 
            WHERE tenant_id = $1 
              AND role = 'SUPERMARKET_STAFF'
            UNION ALL
            SELECT 
                id as user_id, 
                COALESCE(name, 'Pending Invite') as name, 
                email, 
                role, 
                'pending'::text as status, 
                null as last_login, 
                created_at, 
                true as is_pending
            FROM invitations
            WHERE tenant_id = $1 
              AND role = 'SUPERMARKET_STAFF' 
              AND used = FALSE
              AND expires_at > NOW()
            ORDER BY is_pending ASC, created_at DESC
        `;
        
        const result = await db.query(query, [tenantId]);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch staff' });
    }
};

exports.inviteStaff = async (req, res) => {
    try {
        const { tenantId } = req.user;
        const { name, email } = req.body;

        // Check if exists
        const check = await db.query('SELECT * FROM users WHERE email = $1', [email]);
        if (check.rows.length > 0) {
            return res.status(400).json({ error: 'Email already exists' });
        }

        const { queueInvitationEmail } = require('../jobs/email.queue');
        
        const token = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + 72); // 72 hours

        await db.query(
            'INSERT INTO invitations (token, email, role, tenant_id, expires_at, name) VALUES ($1, $2, $3, $4, $5, $6)',
            [token, email, 'SUPERMARKET_STAFF', tenantId, expiresAt, name]
        );

        // Get tenant name for email
        const tenantRes = await db.query('SELECT name FROM tenants WHERE tenant_id = $1', [tenantId]);
        const tenantName = tenantRes.rows[0].name;

        await queueInvitationEmail(email, 'SUPERMARKET_STAFF', token, tenantName);

        res.status(201).json({ message: 'Staff invited successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to invite staff' });
    }
};

exports.resendInvite = async (req, res) => {
    try {
        const { tenantId } = req.user;
        const { inviteId } = req.params;

        const check = await db.query('SELECT * FROM invitations WHERE id = $1 AND tenant_id = $2 AND role = $3', [inviteId, tenantId, 'SUPERMARKET_STAFF']);
        if (check.rows.length === 0) return res.status(404).json({ error: 'Invitation not found' });

        const email = check.rows[0].email;

        const { queueInvitationEmail } = require('../jobs/email.queue');
        
        const token = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + 72);

        // Invalidate this tenant's old tokens for the address. Without the
        // tenant_id filter this also burned pending invitations that other
        // supermarkets had sent to the same person.
        await db.query(
            "UPDATE invitations SET used = TRUE WHERE email = $1 AND role = 'SUPERMARKET_STAFF' AND tenant_id = $2",
            [email, tenantId]
        );

        await db.query(
            'INSERT INTO invitations (token, email, role, tenant_id, expires_at) VALUES ($1, $2, $3, $4, $5)',
            [token, email, 'SUPERMARKET_STAFF', tenantId, expiresAt]
        );

        const tenantRes = await db.query('SELECT name FROM tenants WHERE tenant_id = $1', [tenantId]);
        await queueInvitationEmail(email, 'SUPERMARKET_STAFF', token, tenantRes.rows[0].name);

        res.json({ message: 'Invitation resent successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to resend invite' });
    }
};

exports.deactivateStaff = async (req, res) => {
    try {
        const { tenantId } = req.user;
        const { userId } = req.params;

        const result = await db.query(
            "UPDATE users SET status = 'suspended' WHERE id = $1 AND tenant_id = $2 AND role = 'SUPERMARKET_STAFF' RETURNING id",
            [userId, tenantId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Staff member not found' });
        }

        res.json({ message: 'Staff deactivated successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to deactivate staff' });
    }
};

exports.reactivateStaff = async (req, res) => {
    try {
        const { tenantId } = req.user;
        const { userId } = req.params;

        const result = await db.query(
            "UPDATE users SET status = 'active' WHERE id = $1 AND tenant_id = $2 AND role = 'SUPERMARKET_STAFF' RETURNING id",
            [userId, tenantId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Staff member not found' });
        }

        res.json({ message: 'Staff reactivated successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to reactivate staff' });
    }
};
