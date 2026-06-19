require('dotenv').config();
const db = require('./src/db/pool');

async function setupCronLogs() {
  try {
    console.log("Creating job_run_logs table...");
    await db.query(`
      CREATE TABLE IF NOT EXISTS job_run_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        job_name VARCHAR(100) NOT NULL,
        ran_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        accounts_checked INT DEFAULT 0,
        accounts_updated INT DEFAULT 0,
        emails_sent INT DEFAULT 0,
        status VARCHAR(20),
        error_message TEXT
      );
    `);
    console.log("Created table.");
  } catch (e) {
    console.error(e.message);
  } finally {
    process.exit();
  }
}

setupCronLogs();
