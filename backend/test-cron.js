const { licenseExpiryCheck } = require('./src/jobs/cron.js');
async function run() {
  await licenseExpiryCheck();
  console.log("Done");
  process.exit(0);
}
run();
