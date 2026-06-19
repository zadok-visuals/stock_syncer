require('dotenv').config();
const db = require('./src/db/pool');

async function setDailyCron() {
  try {
    const cronSecret = process.env.CRON_SECRET || 'fallback_secret_for_local';
    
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
