const express = require('express');
const router = express.Router();
const staffController = require('../controllers/staff.controller');
const { verifyToken } = require('../middleware/auth.middleware');
const { checkRole } = require('../middleware/rbac.middleware');
const { requireActiveSubscription } = require('../middleware/billingGuard.middleware');

router.use(verifyToken);
router.use(requireActiveSubscription);
router.use(checkRole(['SUPERMARKET_ADMIN']));

router.get('/', staffController.getStaff);
router.post('/', staffController.inviteStaff);
router.post('/:inviteId/resend-invite', staffController.resendInvite);
router.put('/:userId/deactivate', staffController.deactivateStaff);
router.put('/:userId/reactivate', staffController.reactivateStaff);

module.exports = router;
