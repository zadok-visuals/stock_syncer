require('dotenv').config();
const db = require('./src/db/pool');

async function test() {
    try {
        await db.query('BEGIN');
        
        const tenantId = '00000000-0000-0000-0000-000000000000'; // dummy or get an actual one
        // Let's get a real tenant id
        const tenantRes = await db.query('SELECT tenant_id FROM tenants LIMIT 1');
        if (!tenantRes.rows.length) return console.log('no tenants');
        const tId = tenantRes.rows[0].tenant_id;
        
        const vendorName = 'TestVendorAuto' + Date.now();
        
        console.log("Creating vendor...");
        const vendorRes = await db.query(
            "INSERT INTO vendors (company_name, status, subscription_tier) VALUES ($1, 'pending_invite', 'starter') RETURNING vendor_id",
            [vendorName]
        );
        const vendorId = vendorRes.rows[0].vendor_id;
        console.log("Vendor created:", vendorId);
        
        console.log("Linking vendor to tenant...");
        await db.query(
            "INSERT INTO vendor_tenants (vendor_id, tenant_id, status) VALUES ($1, $2, 'pending_invite')",
            [vendorId, tId]
        );
        
        console.log("Vendor tenant linked!");
        await db.query('ROLLBACK');
        console.log("Success");
    } catch(err) {
        console.error("DB Error:", err);
        await db.query('ROLLBACK');
    } finally {
        process.exit();
    }
}
test();
