const express = require('express');
const router = express.Router();
const multer = require('multer');
const vendorController = require('../controllers/vendor.controller');
const { verifyToken } = require('../middleware/auth.middleware');
const { checkRole } = require('../middleware/rbac.middleware');
const { requireActiveSubscription } = require('../middleware/billingGuard.middleware');

const upload = multer({ storage: multer.memoryStorage() });

router.use(verifyToken);
router.use(requireActiveSubscription);
router.get('/', checkRole(['SUPERMARKET_ADMIN', 'SUPERMARKET_STAFF']), vendorController.getVendors);
router.post('/', checkRole(['SUPERMARKET_ADMIN']), vendorController.addVendor);
router.post('/bulk-upload', checkRole(['SUPERMARKET_ADMIN']), upload.single('file'), vendorController.bulkUpload);
router.post('/bulk-invite', checkRole(['SUPERMARKET_ADMIN']), vendorController.bulkInvite);
router.post('/inline', checkRole(['SUPERMARKET_ADMIN']), vendorController.createInline);
router.post('/:vendorId/resend-invite', checkRole(['SUPERMARKET_ADMIN']), vendorController.resendInvite);
router.put('/:vendorId/update-email', checkRole(['SUPERMARKET_ADMIN']), vendorController.updateEmailAndInvite);
router.put('/:vendorId/suspend', checkRole(['SUPERMARKET_ADMIN']), vendorController.suspendVendor);

module.exports = router;
