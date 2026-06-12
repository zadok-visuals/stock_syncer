require('dotenv').config();
const db = require('./src/db/pool');

async function test() {
    try {
        await db.query('BEGIN');
        await db.query("INSERT INTO vendors (company_name, email, status, subscription_tier) VALUES ('Test1', '', 'pending_invite', 'starter')");
        await db.query("INSERT INTO vendors (company_name, email, status, subscription_tier) VALUES ('Test2', '', 'pending_invite', 'starter')");
        console.log("Success");
        await db.query('ROLLBACK');
    } catch(err) {
        console.error(err);
        await db.query('ROLLBACK');
    } finally {
        process.exit();
    }
}
test();
