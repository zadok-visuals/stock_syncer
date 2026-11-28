/**
 * Single source of truth for subscription pricing and licence periods.
 *
 * These numbers were previously duplicated across billing.controller.js,
 * dashboard.controller.js, vendor-portal.controller.js and jobs/cron.js,
 * which is how the yearly figures drifted apart.
 */

/** Supermarket (tenant) subscription fee, in NGN, per billing cycle. */
const TENANT_FEES = Object.freeze({ monthly: 3000, yearly: 25000 });

/**
 * Vendor fees are computed in Postgres by fn_calculate_vendor_fee(vendor_id),
 * which already returns the cycle-appropriate figure by reading
 * vendors.billing_cycle. This multiplier is ONLY for converting a monthly
 * figure to a yearly one while a vendor is mid-switch — i.e. when
 * pending_billing_cycle is 'yearly' but billing_cycle is still 'monthly'.
 */
const VENDOR_YEARLY_MULTIPLIER = 10;

/** Normalise any input to a supported billing cycle. */
const normaliseCycle = (cycle) => (cycle === 'yearly' ? 'yearly' : 'monthly');

/** Supermarket fee for a given billing cycle. */
const tenantFee = (cycle) => TENANT_FEES[normaliseCycle(cycle)];

/** Number of days a licence runs for, for a given billing cycle. */
const licenseDays = (cycle) => (normaliseCycle(cycle) === 'yearly' ? 365 : 30);

/** Returns a new Date one licence period after `from`. */
const addLicensePeriod = (cycle, from = new Date()) => {
    const d = new Date(from);
    d.setDate(d.getDate() + licenseDays(cycle));
    return d;
};

module.exports = {
    TENANT_FEES,
    VENDOR_YEARLY_MULTIPLIER,
    normaliseCycle,
    tenantFee,
    licenseDays,
    addLicensePeriod,
};
