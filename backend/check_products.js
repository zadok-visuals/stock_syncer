require('dotenv').config();
const db = require('./src/db/pool');

async function test() {
    try {
        const res = await db.query(`
            SELECT constraint_name, constraint_type 
            FROM information_schema.table_constraints 
            WHERE table_name = 'products'
        `);
        console.log(res.rows);
    } catch(err) {
        console.error(err);
    } finally {
        process.exit();
    }
}
test();
