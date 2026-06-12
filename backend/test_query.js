require('dotenv').config();
const db = require('./src/db/pool');

async function test() {
    try {
        const result = await db.query("SELECT enumlabel FROM pg_enum JOIN pg_type ON pg_enum.enumtypid = pg_type.oid WHERE typname = 'account_status'");
        console.log("Enum values:", result.rows);
    } catch (e) {
        console.error("DB Error:", e);
    } finally {
        process.exit();
    }
}
test();
