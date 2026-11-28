const express = require('express');
const router = express.Router();
const multer = require('multer');
const productController = require('../controllers/product.controller');
const { verifyToken } = require('../middleware/auth.middleware');
const { checkRole } = require('../middleware/rbac.middleware');
const { requireActiveSubscription } = require('../middleware/billingGuard.middleware');

const upload = multer({ storage: multer.memoryStorage() });

router.use(verifyToken);
router.use(requireActiveSubscription);

// Accessible by Staff and Admin
router.get('/', checkRole(['SUPERMARKET_ADMIN', 'SUPERMARKET_STAFF']), productController.getProducts);
// Scan-to-print lookup, used by staff at the shelf edge.
router.get('/lookup', checkRole(['SUPERMARKET_ADMIN', 'SUPERMARKET_STAFF']), productController.lookupByBarcode);
router.put('/:productId/stock', checkRole(['SUPERMARKET_ADMIN', 'SUPERMARKET_STAFF']), productController.updateStock);

// Admin only
router.post('/', checkRole(['SUPERMARKET_ADMIN']), productController.addProduct);
router.put('/:productId', checkRole(['SUPERMARKET_ADMIN']), productController.editProduct);
router.put('/:productId/vendors', checkRole(['SUPERMARKET_ADMIN']), productController.updateVendors);
router.post('/bulk-upload', checkRole(['SUPERMARKET_ADMIN']), upload.single('file'), productController.bulkUpload);
router.post('/bulk-resolve-stock', checkRole(['SUPERMARKET_ADMIN']), productController.bulkResolveStock);

module.exports = router;
