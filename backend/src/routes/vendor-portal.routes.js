const express = require('express');
const router = express.Router();
const vendorPortalController = require('../controllers/vendor-portal.controller');
const { verifyToken } = require('../middleware/auth.middleware');
const { checkRole } = require('../middleware/rbac.middleware');
const { requireActiveSubscription } = require('../middleware/billingGuard.middleware');

router.use(verifyToken);
router.use(checkRole(['VENDOR']));

router.get('/stats', requireActiveSubscription, vendorPortalController.getStats);
router.get('/stock', requireActiveSubscription, vendorPortalController.getStock);
router.get('/alerts', requireActiveSubscription, vendorPortalController.getAlerts);
router.put('/alerts/:alertId', requireActiveSubscription, vendorPortalController.updateAlertStatus);

// Unrestricted endpoints for restricted vendors
router.get('/billing', vendorPortalController.getBilling);
router.put('/billing-cycle', vendorPortalController.updateBillingCycle);

module.exports = router;
