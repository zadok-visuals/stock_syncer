const express = require('express');
const router = express.Router();
const vendorPortalController = require('../controllers/vendor-portal.controller');
const { verifyToken } = require('../middleware/auth.middleware');
const { checkRole } = require('../middleware/rbac.middleware');
const { requireActiveSubscription } = require('../middleware/billingGuard.middleware');

router.use(verifyToken);
router.use(requireActiveSubscription);
router.use(checkRole(['VENDOR']));

router.get('/stats', vendorPortalController.getStats);
router.get('/stock', vendorPortalController.getStock);
router.get('/alerts', vendorPortalController.getAlerts);
router.put('/alerts/:alertId', vendorPortalController.updateAlertStatus);
router.get('/billing', vendorPortalController.getBilling);
router.put('/billing-cycle', vendorPortalController.updateBillingCycle);

module.exports = router;
