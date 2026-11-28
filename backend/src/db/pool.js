const { Pool } = require('pg');
require('dotenv').config();

/**
 * TLS for the Supabase connection.
 *
 * With no ssl option at all — which is how this file used to be configured —
 * node-postgres connects to the Supabase pooler in plaintext. Verified by
 * inspecting the client socket: unencrypted before, TLS 1.3 after.
 *
 * Supabase presents a self-signed chain at the pooler, so rejectUnauthorized
 * is false by default; the connection is encrypted but the peer is not
 * authenticated. Verifying the chain fails outright until Node is given the
 * Supabase CA, so set DATABASE_SSL_STRICT=true only together with
 * NODE_EXTRA_CA_CERTS pointing at that certificate.
 *
 * Set DATABASE_SSL=false only for a local, non-TLS Postgres.
 */
const sslConfig = () => {
    if (process.env.DATABASE_SSL === 'false') return false;
    return { rejectUnauthorized: process.env.DATABASE_SSL_STRICT === 'true' };
};

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: sslConfig(),
});

// An idle client erroring out should not take the process down.
pool.on('error', (err) => {
    console.error('Unexpected error on idle Postgres client:', err.message);
});

module.exports = {
    /**
     * Run a single statement. Each call checks a client out of the pool and
     * returns it immediately afterwards, so this must NOT be used for
     * multi-statement transactions — use getClient() for those.
     */
    query: (text, params) => pool.query(text, params),

    /**
     * Check out a dedicated client so BEGIN, the statements that follow, and
     * COMMIT all run on the same connection. The caller MUST release it:
     *
     *   const client = await getClient();
     *   try {
     *       await client.query('BEGIN');
     *       ...
     *       await client.query('COMMIT');
     *   } catch (err) {
     *       await client.query('ROLLBACK');
     *       throw err;
     *   } finally {
     *       client.release();
     *   }
     */
    getClient: () => pool.connect(),

    pool,
};
