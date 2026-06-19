const express = require('express');
const router = express.Router();
const alertController = require('../controllers/alert.controller');
const { verifyToken } = require('../middleware/auth.middleware');
const { checkRole } = require('../middleware/rbac.middleware');
const { requireActiveSubscription } = require('../middleware/billingGuard.middleware');

router.use(verifyToken);
router.use(requireActiveSubscription);
// Supermarket Admin can view alerts
router.get('/', checkRole(['SUPERMARKET_ADMIN']), alertController.getAlerts);

module.exports = router;
