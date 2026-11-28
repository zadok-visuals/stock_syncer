const db = require('../db/pool');
const bcrypt = require('bcrypt');
const billingController = require('./billing.controller');

exports.verifyToken = async (req, res) => {
    try {
        const { token } = req.query;
        if (!token) return res.status(400).json({ error: 'Token is required' });

        const result = await db.query(
            "SELECT * FROM invitations WHERE token = $1",
            [token]
        );
        const invite = result.rows[0];

        if (!invite) return res.status(404).json({ error: 'Invalid invitation token.' });
        if (invite.used) return res.status(400).json({ error: 'This invitation has already been used.' });
        if (new Date() > new Date(invite.expires_at)) return res.status(400).json({ error: 'This invitation has expired.' });

        res.json({ email: invite.email, name: invite.name, role: invite.role, tenantId: invite.tenant_id });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to verify token' });
    }
};

exports.acceptInvite = async (req, res) => {
    let client;
    try {
        client = await db.getClient();
        const { token, name, password, termsAccepted, termsVersion } = req.body;
        
        if (!termsAccepted) {
            return res.status(400).json({ error: 'You must accept the Terms of Service and Privacy Policy.' });
        }

        const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
        if (!passwordRegex.test(password)) {
            return res.status(400).json({ error: 'Password must be at least 8 characters long, contain mixed case and at least one number.' });
        }

        await client.query('BEGIN');

        // Verify token again
        const result = await client.query(
            "SELECT * FROM invitations WHERE token = $1 FOR UPDATE",
            [token]
        );
        const invite = result.rows[0];

        if (!invite) throw new Error('Invalid invitation token.');
        if (invite.used) throw new Error('This invitation has already been used.');
        if (new Date() > new Date(invite.expires_at)) throw new Error('This invitation has expired.');

        const hashedPassword = await bcrypt.hash(password, 10);

        let vendorId = null;
        if (invite.role === 'VENDOR') {
            const vendorResult = await client.query('SELECT vendor_id, company_name FROM vendors WHERE email = $1', [invite.email]);
            if (vendorResult.rows.length > 0) {
                vendorId = vendorResult.rows[0].vendor_id;
                const companyName = vendorResult.rows[0].company_name;

                // Mark vendor as active
                await client.query(
                    "UPDATE vendors SET status = 'active', contact_name = COALESCE(contact_name, $1) WHERE vendor_id = $2",
                    [name, vendorId]
                );

                await client.query(
                    "UPDATE vendor_tenants SET status = 'active' WHERE vendor_id = $1 AND tenant_id = $2",
                    [vendorId, invite.tenant_id]
                );

                // Find Supermarket Admin for this tenant
                const adminRes = await client.query(
                    "SELECT email FROM users WHERE tenant_id = $1 AND role = 'SUPERMARKET_ADMIN' LIMIT 1",
                    [invite.tenant_id]
                );
                
                if (adminRes.rows.length > 0) {
                    const adminEmail = adminRes.rows[0].email;
                    // Mock Email Send
                    console.log(`\n========================================`);
                    console.log(`MOCK EMAIL: A vendor has joined StockSync`);
                    console.log(`To: ${adminEmail}`);
                    console.log(`Subject: A vendor has joined StockSync`);
                    console.log(`Body: ${companyName} has accepted your invitation and joined StockSync. They can now monitor their product stock levels on your portal.\n`);
                    console.log(`Vendor: ${companyName}\nContact: ${name}\nEmail: ${invite.email}`);
                    console.log(`========================================\n`);
                }
            }
        }

        // Create user — status='active' is explicitly set so the account is immediately visible
        await client.query(
            `INSERT INTO users (email, name, password, role, tenant_id, vendor_id, status, terms_accepted, terms_accepted_at, terms_version) 
             VALUES ($1, $2, $3, $4, $5, $6, 'active', $7, NOW(), $8)`,
            [invite.email, name, hashedPassword, invite.role, invite.tenant_id, vendorId, termsAccepted, termsVersion]
        );

        // Mark token as used
        await client.query("UPDATE invitations SET used = TRUE WHERE id = $1", [invite.id]);

        await client.query('COMMIT');
        
        if (vendorId) {
            billingController.recalculateVendorTiers(vendorId).catch(console.error);
        }

        res.json({ message: 'Account created successfully. You can now log in.' });
    } catch (err) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        console.error(err);

        let errorMessage = err.message || 'Failed to accept invite';

        // Translate Postgres unique constraint violation into a friendly message
        if (err.code === '23505' && err.constraint === 'users_email_key') {
            errorMessage = 'An account with this email address already exists. Please log in instead.';
        }

        res.status(400).json({ error: errorMessage });
    } finally {
        if (client) client.release();
    }
};
