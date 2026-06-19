const express = require('express');
const { licenseExpiryCheck } = require('../jobs/cron');
const router = express.Router();

router.post('/trigger-license-check', async (req, res) => {
    // Basic protection using CRON_SECRET
    const authHeader = req.headers.authorization;
    const cronSecret = process.env.CRON_SECRET || 'fallback_secret_for_local';
    
    if (!authHeader || authHeader !== `Bearer ${cronSecret}`) {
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
