const db = require('../db/pool');
const { licenseDays, normaliseCycle } = require('../config/pricing');

/**
 * Has this entity actually paid for the billing period it is currently in?
 *
 * Used to gate licence extensions. "This billing period" is taken as the
 * cycle length counted back from now: a successful transaction inside that
 * window means there is a real paid subscription behind the account, even if
 * the stored licence dates have drifted. A transaction from two years ago,
 * or none at all, does not qualify.
 *
 * @param {'tenant'|'vendor'} entityType
 * @param {string} entityId
 * @param {string} cycle  'monthly' | 'yearly'
 * @returns {Promise<boolean>}
 */
const hasPaidForCurrentPeriod = async (entityType, entityId, cycle) => {
    const days = licenseDays(normaliseCycle(cycle));

    const result = await db.query(
        `SELECT 1
         FROM transactions
         WHERE entity_type = $1
           AND entity_id = $2
           AND status = 'successful'
           AND created_at > NOW() - ($3 || ' days')::INTERVAL
         LIMIT 1`,
        [entityType, entityId, String(days)]
    );

    return result.rows.length > 0;
};

module.exports = { hasPaidForCurrentPeriod };
