// Resolve .env against this file, not the shell's working directory, so the
// script behaves the same run from the repo root or from backend/.
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const db = require('../src/db/pool');

async function setDailyCron() {
  try {
    const cronSecret = process.env.CRON_SECRET;

    // Fail closed. This value is baked into the scheduled job as an
    // Authorization header, and the old default was a literal committed to
    // the repo — running without CRON_SECRET would quietly restore it.
    if (!cronSecret) {
      console.error('FATAL: CRON_SECRET is not set. Put it in backend/.env (the same value as in Render) and run this again.');
      process.exit(1);
    }
    
    // Unschedule existing
    try {
      await db.query(`SELECT cron.unschedule('daily-license-check');`);
    } catch(e) {}
    
    console.log("Scheduling daily...");
    await db.query(`
      SELECT cron.schedule(
        'daily-license-check',
        '0 1 * * *',
        $$
        SELECT net.http_post(
          url := 'https://stocksync-backend-epw1.onrender.com/api/cron/trigger-license-check',
          headers := '{"Authorization": "Bearer ${cronSecret}", "Content-Type": "application/json"}'::jsonb
        );
        $$
      );
    `);
    console.log("Daily schedule set.");
  } catch (e) {
    console.error(e.message);
  } finally {
    process.exit();
  }
}
setDailyCron();
