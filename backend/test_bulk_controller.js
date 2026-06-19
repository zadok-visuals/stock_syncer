require('dotenv').config();
const db = require('./src/db/pool');
const { bulkUpload } = require('./src/controllers/product.controller');

async function test() {
    const csvStr = `name,vendor_name,sku,category,unit,threshold,quantity
Apple,FruitCo,APP1,,kg,5,100
Banana,FruitCo,BAN1,Fruit,kg,,50`;

    const req = {
        user: { id: null },
        file: { buffer: Buffer.from(csvStr) }
    };

    const res = {
        status: (code) => { console.log("STATUS:", code); return res; },
        json: (data) => { console.log("JSON:", JSON.stringify(data, null, 2)); process.exit(0); }
    };

    const tRes = await db.query("INSERT INTO tenants (name) VALUES ('TestTenant') RETURNING tenant_id");
    req.user.tenantId = tRes.rows[0].tenant_id;

    const uRes = await db.query("INSERT INTO users (tenant_id, name, email, password, role) VALUES ($1, 'TestUser', 'testuser2@test.com', 'hash', 'SUPERMARKET_ADMIN') RETURNING user_id", [req.user.tenantId]);
    req.user.id = uRes.rows[0].user_id;

    console.log("Running bulkUpload...");
    bulkUpload(req, res);
}
test().catch(console.error);
