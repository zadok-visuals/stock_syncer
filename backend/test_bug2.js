const db = require('./src/db/pool');
const { setTenantTrial } = require('./src/controllers/billing.controller');
async function run() {
  const req = {
    params: { tenantId: '10000000-0000-0000-0000-000000000001' },
    body: { trialEndDate: new Date().toISOString() }
  };
  const res = {
    status: (c) => ({ json: (d) => console.log(c, d) }),
    json: (d) => console.log(200, d)
  };
  await setTenantTrial(req, res);
  process.exit();
}
run();
