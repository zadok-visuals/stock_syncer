require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function runSchema() {
  try {
    const schemaSql = fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8');
    await pool.query(schemaSql);
    console.log('Schema applied successfully');
  } catch (err) {
    console.error('Error applying schema:', err);
  } finally {
    pool.end();
  }
}

runSchema();
