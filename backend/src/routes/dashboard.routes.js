const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboard.controller');
const { verifyToken } = require('../middleware/auth.middleware');
const { checkRole } = require('../middleware/rbac.middleware');

router.use(verifyToken);

// Accessible by Supermarket Admin
router.get('/stats', checkRole(['SUPERMARKET_ADMIN']), dashboardController.getStats);

module.exports = router;
