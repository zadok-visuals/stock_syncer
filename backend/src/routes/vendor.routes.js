const express = require('express');
const router = express.Router();
const vendorController = require('../controllers/vendor.controller');
const { verifyToken } = require('../middleware/auth.middleware');
const { checkRole } = require('../middleware/rbac.middleware');

router.use(verifyToken);
router.get('/', checkRole(['SUPERMARKET_ADMIN', 'SUPERMARKET_STAFF']), vendorController.getVendors);
router.post('/', checkRole(['SUPERMARKET_ADMIN']), vendorController.addVendor);
router.post('/bulk-invite', checkRole(['SUPERMARKET_ADMIN']), vendorController.bulkInvite);
router.post('/:vendorId/resend-invite', checkRole(['SUPERMARKET_ADMIN']), vendorController.resendInvite);
router.put('/:vendorId/update-email', checkRole(['SUPERMARKET_ADMIN']), vendorController.updateEmailAndInvite);
router.put('/:vendorId/suspend', checkRole(['SUPERMARKET_ADMIN']), vendorController.suspendVendor);

module.exports = router;
