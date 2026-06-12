require('dotenv').config();
const db = require('./src/db/pool');

async function test() {
    try {
        const query = `
            SELECT 
                id as user_id, 
                name, 
                email, 
                role, 
                COALESCE(status::text, 'active') as status,
                last_login, 
                created_at, 
                false as is_pending 
            FROM users 
            WHERE tenant_id = '00000000-0000-0000-0000-000000000000' 
              AND role = 'SUPERMARKET_STAFF'
            UNION ALL
            SELECT 
                id as user_id, 
                COALESCE(name, 'Pending Invite') as name, 
                email, 
                role, 
                'pending'::text as status, 
                null as last_login, 
                created_at, 
                true as is_pending
            FROM invitations
            WHERE tenant_id = '00000000-0000-0000-0000-000000000000' 
              AND role = 'SUPERMARKET_STAFF' 
              AND used = FALSE
              AND expires_at > NOW()
            ORDER BY is_pending ASC, created_at DESC
        `;
        const result = await db.query(query);
        console.log("Success", result.rows);
    } catch (e) {
        console.error("DB Error:", e);
    } finally {
        process.exit();
    }
}
test();
