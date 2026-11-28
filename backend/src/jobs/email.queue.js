const Queue = require('bull');
const {
    sendAlertEmail,
    sendInvitationEmail,
    sendDigestEmail,
} = require('../services/email.service');

/**
 * Bull-backed digest queue.
 *
 * Bull needs Redis. This deployment has no Redis configured, and constructing
 * a queue without one leaves Bull retrying a connection forever and makes
 * queue.add() reject — which would be a worse failure than the console.log
 * stub this replaces. So the queue is only created when REDIS_URL is set, and
 * otherwise the digest is sent inline.
 *
 * Set REDIS_URL in the environment to get retries, backoff and a real job
 * record; without it the behaviour is a plain send with no retry.
 */
const REDIS_URL = process.env.REDIS_URL;

let digestQueue = null;

if (REDIS_URL) {
    try {
        digestQueue = new Queue('email-digest', REDIS_URL, {
            defaultJobOptions: {
                attempts: 3,
                backoff: { type: 'exponential', delay: 60000 },
                removeOnComplete: 100,
                removeOnFail: 500,
            },
        });

        // A Redis outage must not take the API process down.
        digestQueue.on('error', (err) => {
            console.error('[EmailQueue] Redis error:', err.message);
        });

        digestQueue.on('failed', (job, err) => {
            console.error(`[EmailQueue] Digest job ${job?.id} failed (attempt ${job?.attemptsMade}):`, err.message);
        });

        // Processor. Single-process app, so it runs alongside the API.
        digestQueue.process(async (job) => {
            const { adminEmail, supermarketName, alerts } = job.data;
            await sendDigestEmail(adminEmail, supermarketName, alerts);
            return { sentTo: adminEmail, alertCount: alerts?.length || 0 };
        });

        console.log('[EmailQueue] Digest queue connected to Redis');
    } catch (err) {
        console.error('[EmailQueue] Could not create digest queue, falling back to direct send:', err.message);
        digestQueue = null;
    }
} else {
    console.log('[EmailQueue] REDIS_URL not set — digest emails will be sent inline without retries');
}

const queueAlertEmail = async (vendorEmail, data) => {
    try {
        await sendAlertEmail(
            vendorEmail,
            data.product_name,
            data.quantity,
            data.threshold,
            data.supermarket_name
        );
    } catch (err) {
        console.error('Failed to send alert email:', err);
    }
};

const queueInvitationEmail = async (email, role, token, companyName) => {
    try {
        await sendInvitationEmail(email, role, token, companyName);
    } catch (err) {
        console.error('Failed to send invitation email:', err);
    }
};

/**
 * Enqueue (or send) a supermarket admin's daily low-stock digest.
 *
 * This was a console.log that discarded the payload, so the 07:00 job built
 * every digest and threw them all away.
 */
const queueDigestEmail = async (adminEmail, supermarketName, alerts) => {
    if (!adminEmail) return;

    const payload = { adminEmail, supermarketName, alerts: alerts || [] };

    if (digestQueue) {
        try {
            await digestQueue.add(payload);
            return;
        } catch (err) {
            console.error('[EmailQueue] Enqueue failed, sending inline instead:', err.message);
        }
    }

    try {
        await sendDigestEmail(adminEmail, supermarketName, alerts || []);
    } catch (err) {
        console.error('Failed to send digest email:', err.message);
    }
};

module.exports = {
    queueAlertEmail,
    queueInvitationEmail,
    queueDigestEmail,
    digestQueue,
};
