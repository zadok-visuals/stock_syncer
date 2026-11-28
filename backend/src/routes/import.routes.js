const express = require('express');
const router = express.Router();
const multer = require('multer');
const importController = require('../controllers/import.controller');
const { verifyToken } = require('../middleware/auth.middleware');
const { checkRole } = require('../middleware/rbac.middleware');
const { requireActiveSubscription } = require('../middleware/billingGuard.middleware');

// 10 MB is generous for a POS catalogue export and bounds the parse work.
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
});

router.use(verifyToken);
router.use(requireActiveSubscription);
router.use(checkRole(['SUPERMARKET_ADMIN']));

// Reads the file and returns headers plus three sample rows. Writes nothing.
router.post('/preview', upload.single('file'), importController.preview);

// Applies a column mapping and imports the rows.
router.post('/confirm', upload.single('file'), importController.confirm);

// Saved column mappings, per tenant.
router.get('/templates', importController.listTemplates);
router.post('/save-template', importController.saveTemplate);

module.exports = router;
