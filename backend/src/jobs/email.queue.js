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

/** How long to wait for an enqueue before giving up and sending inline. */
const ENQUEUE_TIMEOUT_MS = 5000;

/** Suppress repeat connection errors to one line a minute. */
const ERROR_LOG_INTERVAL_MS = 60000;

/** host:port of the configured Redis, with any credentials stripped. */
const redisTarget = (url) => {
    try {
        const u = new URL(url);
        return `${u.protocol}//${u.hostname}:${u.port || '6379'}`;
    } catch {
        return '(unparseable REDIS_URL)';
    }
};

/**
 * Connection errors arrive with wildly varying shapes — a plain Error for a
 * refused connection, an AggregateError for a dual-stack failure, and
 * sometimes an empty message for a TLS mismatch. Logging only err.message
 * therefore produced bare "[EmailQueue] Redis error:" lines that said nothing.
 */
const describeError = (err) => {
    if (!err) return 'unknown error';

    const bits = [];
    if (err.message) bits.push(err.message);
    if (err.name && err.name !== 'Error') bits.push(`name=${err.name}`);
    if (err.code) bits.push(`code=${err.code}`);
    if (err.syscall) bits.push(`syscall=${err.syscall}`);
    if (err.address) bits.push(`address=${err.address}:${err.port ?? '?'}`);

    // AggregateError (IPv6 + IPv4 both failed) hides the real causes in .errors
    if (Array.isArray(err.errors) && err.errors.length) {
        bits.push(`causes=[${err.errors.map((e) => `${e.code || e.name}: ${e.message}`).join('; ')}]`);
    }

    return bits.length ? bits.join(' ') : `${err.constructor?.name || 'Error'} with no message`;
};

/**
 * Bound a Redis operation. ioredis buffers commands while disconnected rather
 * than rejecting them, so without this a call against an unreachable host
 * never settles.
 */
const withTimeout = (promise, label, ms = ENQUEUE_TIMEOUT_MS) =>
    Promise.race([
        promise,
        new Promise((_, reject) => {
            const t = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
            t.unref?.();
        }),
    ]);

let digestQueue = null;
let redisReady = false;
let lastErrorLoggedAt = 0;
let suppressedErrors = 0;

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

        // Only claim a connection once Redis actually says it is ready. The
        // previous "connected to Redis" line printed straight after the
        // constructor, before any connection had been attempted, so it was
        // logged even when every subsequent attempt failed.
        //
        // Bull's Queue emits no 'ready' event — verified against bull@4 — so
        // isReady() is the signal to use. It resolves once the clients are
        // constructed, which still happens when the host is unreachable, so
        // confirm with an actual round trip before claiming success.
        digestQueue.isReady()
            .then(() => withTimeout(digestQueue.client.ping(), 'readiness ping'))
            .then(() => {
                redisReady = true;
                console.log(`[EmailQueue] Digest queue ready on ${redisTarget(REDIS_URL)}`);
            })
            .catch((err) => {
                console.error(
                    `[EmailQueue] Digest queue is NOT reachable at ${redisTarget(REDIS_URL)}: ${describeError(err)}. ` +
                    'Digests will be sent inline. On Render, check you used the Internal Key Value URL ' +
                    '(and rediss:// if the instance requires TLS).'
                );
            });

        // A Redis outage must not take the API process down, and must not
        // bury the rest of the log either: Bull opens three connections and
        // retries each with backoff, so an unreachable host produced an
        // endless stream of identical lines.
        digestQueue.on('error', (err) => {
            redisReady = false;
            const now = Date.now();

            if (now - lastErrorLoggedAt < ERROR_LOG_INTERVAL_MS) {
                suppressedErrors++;
                return;
            }

            const alsoSuppressed = suppressedErrors
                ? ` (${suppressedErrors} further errors suppressed in the last minute)`
                : '';
            suppressedErrors = 0;
            lastErrorLoggedAt = now;

            console.error(
                `[EmailQueue] Redis error against ${redisTarget(REDIS_URL)}: ${describeError(err)}${alsoSuppressed}`
            );
        });

        digestQueue.on('failed', (job, err) => {
            console.error(`[EmailQueue] Digest job ${job?.id} failed (attempt ${job?.attemptsMade}):`, describeError(err));
        });

        // Processor. Single-process app, so it runs alongside the API.
        digestQueue.process(async (job) => {
            const { adminEmail, supermarketName, alerts } = job.data;
            await sendDigestEmail(adminEmail, supermarketName, alerts);
            return { sentTo: adminEmail, alertCount: alerts?.length || 0 };
        });

        console.log(`[EmailQueue] Digest queue configured for ${redisTarget(REDIS_URL)}, connecting…`);
    } catch (err) {
        console.error('[EmailQueue] Could not create digest queue, falling back to direct send:', describeError(err));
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
            // ioredis buffers commands while disconnected rather than
            // rejecting them, so a down Redis would leave this awaiting
            // forever and the nightly digest job would hang partway through
            // its loop. Bound the wait and fall back to sending inline.
            await withTimeout(digestQueue.add(payload), 'enqueue');
            return;
        } catch (err) {
            console.error(
                `[EmailQueue] Enqueue failed${redisReady ? '' : ' (Redis not connected)'}, sending inline instead: ${describeError(err)}`
            );
        }
    }

    try {
        await sendDigestEmail(adminEmail, supermarketName, alerts || []);
    } catch (err) {
        console.error('Failed to send digest email:', describeError(err));
    }
};

module.exports = {
    queueAlertEmail,
    queueInvitationEmail,
    queueDigestEmail,
    digestQueue,
};
