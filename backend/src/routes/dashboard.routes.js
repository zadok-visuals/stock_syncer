const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboard.controller');
const { verifyToken } = require('../middleware/auth.middleware');
const { checkRole } = require('../middleware/rbac.middleware');

router.use(verifyToken);

// Accessible by Supermarket Admin
router.get('/stats', checkRole(['SUPERMARKET_ADMIN', 'SUPERMARKET_STAFF']), dashboardController.getStats);
router.get('/billing', checkRole(['SUPERMARKET_ADMIN']), dashboardController.getBilling);
router.put('/billing-cycle', checkRole(['SUPERMARKET_ADMIN']), dashboardController.updateBillingCycle);

// License status — accessible by both SUPERMARKET_ADMIN and VENDOR
router.get('/license-status', checkRole(['SUPERMARKET_ADMIN', 'VENDOR']), dashboardController.getLicenseStatus);

module.exports = router;
