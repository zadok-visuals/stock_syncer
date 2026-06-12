/**
 * One-time patch: Set status = 'active' for all SUPERMARKET_STAFF users
 * who were created without a status (NULL) due to the missing status field
 * in the original invitation acceptance flow.
 */
require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function patch() {
    try {
        const result = await pool.query(
            `UPDATE users 
             SET status = 'active' 
             WHERE role = 'SUPERMARKET_STAFF' AND status IS NULL
             RETURNING id, email`
        );
        if (result.rows.length === 0) {
            console.log('✅ No staff users needed patching (all already have a status set).');
        } else {
            console.log(`✅ Patched ${result.rows.length} staff user(s) to status = 'active':`);
            result.rows.forEach(u => console.log(`   - ${u.email} (id: ${u.id})`));
        }
    } catch (err) {
        console.error('❌ Patch failed:', err.message);
    } finally {
        await pool.end();
    }
}

patch();
