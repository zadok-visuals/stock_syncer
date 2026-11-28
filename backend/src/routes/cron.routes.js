const express = require('express');
const crypto = require('crypto');
const { licenseExpiryCheck } = require('../jobs/cron');
const router = express.Router();

// Warn loudly at startup rather than only when a request arrives.
if (!process.env.CRON_SECRET) {
    console.error('FATAL: CRON_SECRET env var not set — POST /api/cron/trigger-license-check will refuse every request');
}

/** Constant-time bearer-token comparison. */
const secretMatches = (authHeader, secret) => {
    const expected = `Bearer ${secret}`;
    if (typeof authHeader !== 'string') return false;

    const a = Buffer.from(authHeader, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return false;

    return crypto.timingSafeEqual(a, b);
};

router.post('/trigger-license-check', async (req, res) => {
    const cronSecret = process.env.CRON_SECRET;

    // Fail closed. There is no fallback secret: this endpoint runs real
    // tokenised card charges, and the previous literal default was committed
    // to the repository, so anyone who read it could trigger billing.
    if (!cronSecret) {
        console.error('FATAL: CRON_SECRET env var not set — refusing cron trigger');
        return res.status(500).json({ error: 'Cron endpoint is not configured' });
    }

    if (!secretMatches(req.headers.authorization, cronSecret)) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    try {
        const stats = await licenseExpiryCheck();
        res.status(200).json({ success: true, stats });
    } catch (err) {
        console.error('Manual cron trigger failed:', err);
        res.status(500).json({ error: 'Cron execution failed' });
    }
});

module.exports = router;
