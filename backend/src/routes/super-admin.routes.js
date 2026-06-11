const express = require('express');
const router = express.Router();
const superAdminController = require('../controllers/super-admin.controller');
const { verifyToken } = require('../middleware/auth.middleware');
const { checkRole } = require('../middleware/rbac.middleware');

router.use(verifyToken);
router.use(checkRole(['SUPER_ADMIN']));

router.get('/tenants', superAdminController.getTenants);
router.post('/tenants', superAdminController.createTenant);
router.put('/tenants/:tenantId/deactivate', superAdminController.deactivateTenant);
router.put('/tenants/:tenantId/activate', superAdminController.activateTenant);
router.post('/tenants/:tenantId/trial', superAdminController.applyFreeTrial);
router.post('/admins', superAdminController.createAdmin);

module.exports = router;
