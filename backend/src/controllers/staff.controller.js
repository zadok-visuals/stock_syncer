const db = require('../db/pool');
const crypto = require('crypto');

exports.getStaff = async (req, res) => {
    try {
        const { tenantId } = req.user;
        
        const query = `
            SELECT id as user_id, name, email, role, status, last_login, created_at 
            FROM users 
            WHERE tenant_id = $1 AND role = 'SUPERMARKET_STAFF'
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

        // Generate a random temporary password or just insert a dummy and send a reset link
        // We will do the reset link approach
        const resetToken = crypto.randomBytes(32).toString('hex');
        const resetTokenExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

        await db.query(
            "INSERT INTO users (tenant_id, name, email, role, password, reset_token, reset_token_expiry) VALUES ($1, $2, $3, 'SUPERMARKET_STAFF', 'INVITED_NO_PASS', $4, $5)",
            [tenantId, name, email, resetToken, resetTokenExpiry]
        );

        // MOCK EMAIL SENDING
        const inviteLink = `http://localhost:5173/reset-password?token=${resetToken}`;
        console.log(`\n========================================`);
        console.log(`MOCK EMAIL: Staff Invite to ${email}`);
        console.log(`Hello ${name},`);
        console.log(`You have been invited to join the Supermarket Staff on StockSync.`);
        console.log(`Please set your password here: ${inviteLink}`);
        console.log(`========================================\n`);

        res.status(201).json({ message: 'Staff invited successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to invite staff' });
    }
};

exports.deactivateStaff = async (req, res) => {
    try {
        const { tenantId } = req.user;
        const { userId } = req.params;

        await db.query(
            "UPDATE users SET status = 'suspended' WHERE id = $1 AND tenant_id = $2 AND role = 'SUPERMARKET_STAFF'",
            [userId, tenantId]
        );

        res.json({ message: 'Staff deactivated successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to deactivate staff' });
    }
};
