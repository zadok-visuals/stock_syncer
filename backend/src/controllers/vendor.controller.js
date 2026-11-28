const db = require('../db/pool');
const crypto = require('crypto');
const { queueInvitationEmail } = require('../jobs/email.queue');
const billingController = require('./billing.controller');

exports.getVendors = async (req, res) => {
    try {
        const { tenantId } = req.user;
        
        const query = `
            SELECT v.*, vt.status as link_status, 
                   (SELECT COUNT(*) FROM products p WHERE p.vendor_id = v.vendor_id AND p.tenant_id = $1) as products_count,
                   (SELECT created_at FROM users u WHERE u.vendor_id = v.vendor_id ORDER BY created_at DESC LIMIT 1) as joined_date,
                   (SELECT last_login FROM users u WHERE u.vendor_id = v.vendor_id ORDER BY last_login DESC LIMIT 1) as last_login
            FROM vendors v
            JOIN vendor_tenants vt ON v.vendor_id = vt.vendor_id
            WHERE vt.tenant_id = $1
            ORDER BY v.created_at DESC
        `;
        
        const result = await db.query(query, [tenantId]);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch vendors' });
    }
};

exports.addVendor = async (req, res) => {
    let client;
    try {
        client = await db.getClient();
        const { tenantId } = req.user;
        const { company_name, contact_name, email, phone } = req.body;

        if (!email) {
            return res.status(400).json({ error: 'Email is required' });
        }

        await client.query('BEGIN');

        // 1. Create vendor
        const vendorResult = await client.query(
            "INSERT INTO vendors (company_name, contact_name, email, phone, status, subscription_tier, trial_ends_at, license_expires_at) VALUES ($1, $2, $3, $4, 'trial', 'starter', NOW() + INTERVAL '14 days', NOW() + INTERVAL '14 days') RETURNING vendor_id",
            [company_name, contact_name, email, phone]
        );
        const vendorId = vendorResult.rows[0].vendor_id;

        // 2. Link to tenant
        await client.query(
            "INSERT INTO vendor_tenants (vendor_id, tenant_id, status) VALUES ($1, $2, 'invited')",
            [vendorId, tenantId]
        );

        const token = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + 72); // 72 hours

        await client.query(
            'INSERT INTO invitations (token, email, role, tenant_id, expires_at, name) VALUES ($1, $2, $3, $4, $5, $6)',
            [token, email, 'VENDOR', tenantId, expiresAt, contact_name]
        );

        // Get tenant name for email
        const tenantRes = await client.query('SELECT name FROM tenants WHERE tenant_id = $1', [tenantId]);
        const tenantName = tenantRes.rows[0].name;

        await queueInvitationEmail(email, 'VENDOR', token, tenantName);

        await client.query('COMMIT');
        
        billingController.recalculateVendorTiers(vendorId).catch(console.error);
        
        res.status(201).json({ message: 'Vendor added and invited successfully' });
    } catch (err) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        console.error(err);
        res.status(500).json({ error: 'Failed to add vendor' });
    } finally {
        if (client) client.release();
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
        
        if (!email) return res.status(400).json({ error: 'Vendor does not have an email address' });

        const token = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + 72);

        // Invalidate this tenant's old tokens for the address. Without the
        // tenant_id filter this also burned pending invitations that other
        // supermarkets had sent to the same vendor.
        await db.query(
            "UPDATE invitations SET used = TRUE WHERE email = $1 AND role = 'VENDOR' AND tenant_id = $2",
            [email, tenantId]
        );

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

        // Suspend only THIS supermarket's link to the vendor.
        //
        // This used to also set vendors.status = 'suspended', which is the
        // vendor's platform-wide account and billing status — so one
        // supermarket suspending a shared supplier cut that supplier off from
        // every other supermarket and zeroed their subscription.
        const result = await db.query(
            "UPDATE vendor_tenants SET status = 'suspended' WHERE vendor_id = $1 AND tenant_id = $2 RETURNING id",
            [vendorId, tenantId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Vendor not found' });
        }

        // The vendor's fee drops because recalculateVendorTiers only counts
        // vendor_tenants rows with status = 'active'.
        billingController.recalculateVendorTiers(vendorId).catch(console.error);

        res.json({ message: 'Vendor suspended successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to suspend vendor' });
    }
};

exports.updateEmailAndInvite = async (req, res) => {
    let client;
    try {
        client = await db.getClient();
        const { tenantId } = req.user;
        const { vendorId } = req.params;
        const { email, contact_name, phone, sendInvite } = req.body;

        if (!email) return res.status(400).json({ error: 'Email is required' });

        await client.query('BEGIN');

        // Check if vendor exists for tenant
        const check = await client.query(
            "SELECT v.vendor_id FROM vendors v JOIN vendor_tenants vt ON v.vendor_id = vt.vendor_id WHERE v.vendor_id = $1 AND vt.tenant_id = $2",
            [vendorId, tenantId]
        );
        if (check.rows.length === 0) {
             await client.query('ROLLBACK');
             return res.status(404).json({ error: 'Vendor not found' });
        }

        const newStatus = sendInvite ? 'invited' : 'pending_invite';

        // Only contact details go on the vendor row. 'invited' and
        // 'pending_invite' describe the state of this tenant's relationship
        // with the vendor, not the vendor's account standing — writing them to
        // vendors.status wiped the billing status of an active paying vendor
        // and dropped them out of the MRR figures.
        await client.query(
            "UPDATE vendors SET email = $1, contact_name = $2, phone = $3 WHERE vendor_id = $4",
            [email, contact_name || null, phone || null, vendorId]
        );

        await client.query(
            "UPDATE vendor_tenants SET status = $1 WHERE vendor_id = $2 AND tenant_id = $3",
            [newStatus, vendorId, tenantId]
        );

        if (sendInvite) {
            const token = crypto.randomBytes(32).toString('hex');
            const expiresAt = new Date();
            expiresAt.setHours(expiresAt.getHours() + 72);

            await client.query(
                'INSERT INTO invitations (token, email, role, tenant_id, expires_at, name) VALUES ($1, $2, $3, $4, $5, $6)',
                [token, email, 'VENDOR', tenantId, expiresAt, contact_name]
            );

            const tenantRes = await client.query('SELECT name FROM tenants WHERE tenant_id = $1', [tenantId]);
            await queueInvitationEmail(email, 'VENDOR', token, tenantRes.rows[0].name);
        }

        await client.query('COMMIT');
        res.json({ message: sendInvite ? 'Email updated and invite sent' : 'Email updated successfully' });
    } catch (err) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        console.error(err);
        res.status(500).json({ error: 'Failed to update email' });
    } finally {
        if (client) client.release();
    }
};

exports.bulkInvite = async (req, res) => {
    let client;
    try {
        client = await db.getClient();
        const { tenantId } = req.user;
        const { vendors } = req.body; // Array of { vendor_id, email, contact_name, phone }

        if (!vendors || !Array.isArray(vendors) || vendors.length === 0) {
            return res.status(400).json({ error: 'Invalid vendors data' });
        }

        await client.query('BEGIN');

        const tenantRes = await client.query('SELECT name FROM tenants WHERE tenant_id = $1', [tenantId]);
        const tenantName = tenantRes.rows[0].name;

        for (const v of vendors) {
            if (!v.email) continue; // skip if no email

            // Verify
            const check = await client.query(
                "SELECT v.vendor_id FROM vendors v JOIN vendor_tenants vt ON v.vendor_id = vt.vendor_id WHERE v.vendor_id = $1 AND vt.tenant_id = $2",
                [v.vendor_id, tenantId]
            );
            if (check.rows.length === 0) continue;

            // As in updateEmailAndInvite: 'invited' belongs on the link, not on
            // the vendor's account status.
            await client.query(
                "UPDATE vendors SET email = $1, contact_name = $2, phone = $3, company_name = COALESCE($5, company_name) WHERE vendor_id = $4",
                [v.email, v.contact_name || null, v.phone || null, v.vendor_id, v.company_name || null]
            );
            
            await client.query(
                "UPDATE vendor_tenants SET status = 'invited' WHERE vendor_id = $1 AND tenant_id = $2",
                [v.vendor_id, tenantId]
            );

            const token = crypto.randomBytes(32).toString('hex');
            const expiresAt = new Date();
            expiresAt.setHours(expiresAt.getHours() + 72);

            await client.query(
                'INSERT INTO invitations (token, email, role, tenant_id, expires_at, name) VALUES ($1, $2, $3, $4, $5, $6)',
                [token, v.email, 'VENDOR', tenantId, expiresAt, v.contact_name]
            );

            await queueInvitationEmail(v.email, 'VENDOR', token, tenantName);
        }

        await client.query('COMMIT');
        res.json({ message: 'Invites sent successfully' });
    } catch (err) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        console.error(err);
        res.status(500).json({ error: 'Failed to process bulk invites' });
    } finally {
        if (client) client.release();
    }
};

const { parse } = require('csv-parse');

exports.bulkUpload = async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No CSV file uploaded' });
    }

    try {
        const { tenantId } = req.user;
        const csvData = req.file.buffer.toString('utf8');
        
        // Trim headers to match the product parser: a leading space in
        // " company_name" previously made every row look nameless and the
        // whole file imported nothing.
        parse(csvData, { columns: (headers) => headers.map(h => String(h ?? '').trim()), skip_empty_lines: true, comment: '#' }, async (err, records) => {
            if (err) return res.status(400).json({ error: 'Failed to parse CSV' });

            if (records.length === 0) {
                return res.status(400).json({ error: 'No valid vendors found in this file.' });
            }

            let client;
            try {
                client = await db.getClient();
                await client.query('BEGIN');

                let processedRows = 0;
                let importedCount = 0;
                let skippedCount = 0;
                
                for (let i = 0; i < records.length; i++) {
                    const row = records[i];
                    processedRows++;
                    
                    const vendorName = row.company_name ? row.company_name.trim() : null;
                    if (!vendorName) continue;
                    
                    // Duplicate check (case-insensitive) for this tenant
                    const dupCheck = await client.query(
                        `SELECT v.vendor_id FROM vendors v 
                         JOIN vendor_tenants vt ON v.vendor_id = vt.vendor_id
                         WHERE vt.tenant_id = $1 AND LOWER(v.company_name) = LOWER($2)`,
                        [tenantId, vendorName]
                    );
                    
                    if (dupCheck.rows.length > 0) {
                        skippedCount++;
                        continue;
                    }
                    
                    const email = row.email ? row.email.trim() : '';
                    const phone = row.phone ? row.phone.trim() : null;
                    const contact = row.contact_name ? row.contact_name.trim() : null;
                    
                    const vendorRes = await client.query(
                        "INSERT INTO vendors (company_name, email, phone, contact_name, status, subscription_tier, trial_ends_at, license_expires_at) VALUES ($1, $2, $3, $4, 'trial', 'starter', NOW() + INTERVAL '14 days', NOW() + INTERVAL '14 days') RETURNING vendor_id",
                        [vendorName, email, phone, contact]
                    );
                    
                    await client.query(
                        "INSERT INTO vendor_tenants (vendor_id, tenant_id, status) VALUES ($1, $2, 'pending_invite')",
                        [vendorRes.rows[0].vendor_id, tenantId]
                    );
                    
                    importedCount++;
                }
                
                await client.query('COMMIT');
                
                res.json({ 
                    message: `Successfully processed ${processedRows} rows`,
                    summary: {
                        processedRows,
                        importedCount,
                        skippedCount
                    }
                });
            } catch (innerErr) {
                if (client) await client.query('ROLLBACK').catch(() => {});
                console.error(innerErr);
                res.status(500).json({ error: 'Database error during vendor bulk upload' });
            } finally {
                if (client) client.release();
            }
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
};

exports.createInline = async (req, res) => {
    let client;
    try {
        const { tenantId } = req.user;
        const { company_name } = req.body;

        if (!company_name || !company_name.trim()) {
            return res.status(400).json({ error: 'Vendor name is required' });
        }

        const name = company_name.trim();

        // Check if already exists for this tenant
        const dupCheck = await client.query(
            `SELECT v.vendor_id, v.company_name FROM vendors v 
             JOIN vendor_tenants vt ON v.vendor_id = vt.vendor_id
             WHERE vt.tenant_id = $1 AND LOWER(v.company_name) = LOWER($2)`,
            [tenantId, name]
        );

        if (dupCheck.rows.length > 0) {
            return res.json({ vendor_id: dupCheck.rows[0].vendor_id, company_name: dupCheck.rows[0].company_name, existed: true });
        }

        client = await db.getClient();
        await client.query('BEGIN');

        const vendorRes = await client.query(
            "INSERT INTO vendors (company_name, email, status, subscription_tier) VALUES ($1, '', 'pending_invite', 'starter') RETURNING vendor_id, company_name",
            [name]
        );

        await client.query(
            "INSERT INTO vendor_tenants (vendor_id, tenant_id, status) VALUES ($1, $2, 'pending_invite')",
            [vendorRes.rows[0].vendor_id, tenantId]
        );

        await client.query('COMMIT');

        res.status(201).json({ vendor_id: vendorRes.rows[0].vendor_id, company_name: vendorRes.rows[0].company_name, existed: false });
    } catch (err) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        console.error(err);
        res.status(500).json({ error: 'Failed to create vendor' });
    } finally {
        if (client) client.release();
    }
};
