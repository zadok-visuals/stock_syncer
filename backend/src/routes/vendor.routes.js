const express = require('express');
const router = express.Router();
const vendorController = require('../controllers/vendor.controller');
const { verifyToken } = require('../middleware/auth.middleware');
const { checkRole } = require('../middleware/rbac.middleware');

router.use(verifyToken);
router.use(checkRole(['SUPERMARKET_ADMIN']));

router.get('/', vendorController.getVendors);
router.post('/', vendorController.addVendor);
router.put('/:vendorId/suspend', vendorController.suspendVendor);

module.exports = router;
