const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const db = require('../db/pool');

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dev';
const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_TIME_MS = 15 * 60 * 1000; // 15 minutes

// Password minimum: 8 characters, mixed case, one number
const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

exports.checkSetupStatus = async (req, res) => {
    try {
        const result = await db.query("SELECT COUNT(*) FROM users WHERE role = 'SUPER_ADMIN'");
        const hasSuperAdmin = parseInt(result.rows[0].count, 10) > 0;
        res.json({ hasSuperAdmin });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
};

exports.register = async (req, res) => {
    let client;
    try {
        client = await db.getClient();
        const { email, name, password, role, tenantId, tenantName, termsAccepted, termsVersion } = req.body;

        if (!termsAccepted) {
            return res.status(400).json({ error: 'You must accept the Terms of Service and Privacy Policy.' });
        }

        if (!passwordRegex.test(password)) {
            return res.status(400).json({ error: 'Password must be at least 8 characters long, contain mixed case and at least one number.' });
        }

        if (role === 'SUPER_ADMIN') {
            const superAdminCheck = await client.query("SELECT id FROM users WHERE role = 'SUPER_ADMIN' LIMIT 1");
            if (superAdminCheck.rows.length > 0) {
                return res.status(403).json({ error: 'A Super Admin already exists. Additional Super Admins must be created from the dashboard.' });
            }
        }

        // Check if user exists
        const userCheck = await client.query('SELECT * FROM users WHERE email = $1', [email]);
        if (userCheck.rows.length > 0) {
            return res.status(400).json({ error: 'Email already in use.' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        await client.query('BEGIN');

        let finalTenantId = tenantId || null;
        let vendorId = null;

        // Auto-create tenant for SUPERMARKET_ADMIN self-registration
        if (role === 'SUPERMARKET_ADMIN' && !finalTenantId) {
            const tName = tenantName || `${name}'s Supermarket`;
            const tRes = await client.query(
                "INSERT INTO tenants (name, subscription_status, trial_ends_at, license_expires_at) VALUES ($1, 'trial', NOW() + INTERVAL '14 days', NOW() + INTERVAL '14 days') RETURNING tenant_id",
                [tName]
            );
            finalTenantId = tRes.rows[0].tenant_id;
        }

        // Link vendor for VENDOR registration
        if (role === 'VENDOR') {
            const vendorCheck = await client.query('SELECT vendor_id FROM vendors WHERE email = $1', [email]);
            if (vendorCheck.rows.length > 0) {
                vendorId = vendorCheck.rows[0].vendor_id;
            } else {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: 'No vendor profile found for this email. Ask a supermarket to invite you first.' });
            }
        }

        const result = await client.query(
            'INSERT INTO users (email, name, password, role, tenant_id, vendor_id, terms_accepted, terms_accepted_at, terms_version) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), $8) RETURNING id, email, name, role',
            [email, name, hashedPassword, role, finalTenantId, vendorId, termsAccepted, termsVersion]
        );

        await client.query('COMMIT');
        res.status(201).json({ message: 'User registered successfully', user: result.rows[0] });
    } catch (err) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (client) client.release();
    }
};

exports.login = async (req, res) => {
    try {
        const { email, password } = req.body;

        const result = await db.query('SELECT * FROM users WHERE email = $1', [email]);
        const user = result.rows[0];

        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Check account lock
        if (user.locked_until && new Date(user.locked_until) > new Date()) {
            return res.status(403).json({ error: 'Account is locked. Please try again later.' });
        }

        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            let failedAttempts = user.failed_login_attempts + 1;
            let lockedUntil = null;

            if (failedAttempts >= MAX_LOGIN_ATTEMPTS) {
                lockedUntil = new Date(Date.now() + LOCK_TIME_MS);
            }

            await db.query('UPDATE users SET failed_login_attempts = $1, locked_until = $2 WHERE id = $3', [failedAttempts, lockedUntil, user.id]);

            if (lockedUntil) {
                return res.status(403).json({ error: 'Account locked due to too many failed attempts.' });
            }
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // The password is correct, but the account may have been deactivated.
        // deactivateStaff sets users.status = 'suspended'; without this check a
        // deactivated user kept logging in with full access.
        if (user.status === 'suspended') {
            return res.status(401).json({
                message: 'Your account has been deactivated. Contact your administrator.',
                // `error` as well, because the frontend surfaces data.error.
                error: 'Your account has been deactivated. Contact your administrator.'
            });
        }

        // Successful login, reset attempts and update last_login
        await db.query('UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login = NOW() WHERE id = $1', [user.id]);

        const token = jwt.sign(
            { id: user.id, role: user.role, tenantId: user.tenant_id, vendorId: user.vendor_id },
            JWT_SECRET,
            { expiresIn: '1d' }
        );

        res.json({
            message: 'Login successful',
            token,
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role,
                tenantId: user.tenant_id,
                vendorId: user.vendor_id
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
};

exports.forgotPassword = async (req, res) => {
    try {
        const { email } = req.body;
        const result = await db.query('SELECT id FROM users WHERE email = $1', [email]);
        const user = result.rows[0];

        if (!user) {
            // Do not reveal if user exists or not
            return res.json({ message: 'If that email exists, a password reset link has been sent.' });
        }

        const resetToken = crypto.randomBytes(32).toString('hex');
        const resetTokenExpiry = new Date(Date.now() + 15 * 60 * 1000); // 15 mins

        await db.query(
            'UPDATE users SET reset_token = $1, reset_token_expiry = $2 WHERE id = $3',
            [resetToken, resetTokenExpiry, user.id]
        );

        // MOCK EMAIL SENDING
        const resetLink = `http://localhost:5173/reset-password?token=${resetToken}`;
        console.log(`\n========================================`);
        console.log(`MOCK EMAIL: Password Reset Link for ${email}`);
        console.log(`Link: ${resetLink}`);
        console.log(`========================================\n`);

        res.json({ message: 'If that email exists, a password reset link has been sent.' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
};

exports.resetPassword = async (req, res) => {
    try {
        const { token, newPassword } = req.body;

        if (!passwordRegex.test(newPassword)) {
            return res.status(400).json({ error: 'Password must be at least 8 characters long, contain mixed case and at least one number.' });
        }

        const result = await db.query(
            'SELECT * FROM users WHERE reset_token = $1 AND reset_token_expiry > NOW()',
            [token]
        );
        const user = result.rows[0];

        if (!user) {
            return res.status(400).json({ error: 'Invalid or expired reset token.' });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);

        await db.query(
            'UPDATE users SET password = $1, reset_token = NULL, reset_token_expiry = NULL WHERE id = $2',
            [hashedPassword, user.id]
        );

        res.json({ message: 'Password has been reset successfully.' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
};
