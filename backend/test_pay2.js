require('dotenv').config();
const db = require('./src/db/pool');
async function test() {
    try {
        await db.query(
            "INSERT INTO transactions (tx_ref, entity_type, entity_id, amount, status) VALUES ($1, $2, $3, $4, 'pending')",
            ['tx-test-123', 'vendor', 1, "5,000"]
        );
        console.log("SUCCESS");
    } catch(err) {
        console.error("ERROR:", err.message);
    }
    process.exit(0);
}
test();
