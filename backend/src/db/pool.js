const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    // Add SSL for production if required by Supabase
    // ssl: {
    //     rejectUnauthorized: false
    // }
});

module.exports = {
    query: (text, params) => pool.query(text, params),
};
