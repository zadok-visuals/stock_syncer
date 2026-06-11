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

        // MOCK EMAIL SENDING
        console.log(`\n========================================`);
        console.log(`MOCK EMAIL: Vendor Invite to ${email}`);
        console.log(`Hello ${contact_name || company_name},`);
        console.log(`You have been invited to connect with a supermarket on StockSync.`);
        console.log(`Link: http://localhost:5173/register?role=VENDOR`);
        console.log(`========================================\n`);

        await db.query('COMMIT');
        res.status(201).json({ message: 'Vendor added and invited successfully' });
    } catch (err) {
        await db.query('ROLLBACK');
        console.error(err);
        res.status(500).json({ error: 'Failed to add vendor' });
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
