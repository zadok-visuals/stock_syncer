require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/stock_syncer_db',
});

async function runMigration() {
  console.log('Starting migration for product_vendors...');
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // 1. Run schema.sql to ensure table exists
    const schemaPath = path.join(__dirname, '..', 'schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await client.query(schemaSql);
    console.log('Executed schema.sql');
    
    // 2. Backfill existing relationships
    const backfillQuery = `
      INSERT INTO product_vendors (product_id, vendor_id, tenant_id)
      SELECT product_id, vendor_id, tenant_id
      FROM products
      WHERE vendor_id IS NOT NULL
      ON CONFLICT (product_id, vendor_id) DO NOTHING;
    `;
    const res = await client.query(backfillQuery);
    console.log(`Backfilled ${res.rowCount} relationships into product_vendors.`);
    
    await client.query('COMMIT');
    console.log('Migration completed successfully.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', err);
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();
