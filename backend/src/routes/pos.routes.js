const express = require('express');
const router = express.Router();
const posController = require('../controllers/pos.controller');
const { verifyToken } = require('../middleware/auth.middleware');
const { checkRole } = require('../middleware/rbac.middleware');
const { requireActiveSubscription } = require('../middleware/billingGuard.middleware');

router.use(verifyToken);
router.use(requireActiveSubscription);

// The till is worked by staff; the supermarket admin needs it too, both to
// cover a lane and to reprint a receipt.
router.use(checkRole(['SUPERMARKET_STAFF', 'SUPERMARKET_ADMIN']));

router.post('/checkout', posController.checkout);
router.get('/sales', posController.getSales);
router.get('/sales/:id', posController.getSale);

module.exports = router;
