const db = require('./src/db/pool');
const billingController = require('./src/controllers/billing.controller');

async function run() {
    console.log("Recalculating vendor tiers...");
    await billingController.recalculateVendorTiers();
    console.log("Done.");
    process.exit(0);
}
run();
