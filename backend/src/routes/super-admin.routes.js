const express = require('express');
const router = express.Router();
const superAdminController = require('../controllers/super-admin.controller');
const { verifyToken } = require('../middleware/auth.middleware');
const { checkRole } = require('../middleware/rbac.middleware');

router.use(verifyToken);
router.use(checkRole(['SUPER_ADMIN']));

const billingController = require('../controllers/billing.controller');

router.get('/pending-tenants', superAdminController.getPendingTenants);
router.post('/tenants/:tenantId/approve', superAdminController.approveTenant);

router.get('/tenants', superAdminController.getTenants);
router.post('/tenants', superAdminController.createTenant);
router.put('/tenants/:tenantId/deactivate', superAdminController.deactivateTenant);
router.put('/tenants/:tenantId/activate', superAdminController.activateTenant);
router.post('/tenants/:tenantId/trial', superAdminController.applyFreeTrial);
router.post('/admins', superAdminController.createAdmin);

// Billing Routes
router.get('/billing', billingController.getBillingSummary);
// Tenant Billing
router.post('/billing/tenants/:tenantId/fee', billingController.updateTenantFee);
router.post('/billing/tenants/:tenantId/pay', billingController.markTenantPaid);
router.post('/billing/tenants/:tenantId/trial', billingController.setTenantTrial);
router.post('/billing/tenants/:tenantId/status', billingController.updateTenantStatus);
router.post('/billing/tenants/:tenantId/billing-date', billingController.updateTenantBillingDate);
// Vendor Billing
router.post('/billing/vendors/:vendorId/pay', billingController.markVendorPaid);
router.post('/billing/vendors/:vendorId/trial', billingController.setVendorTrial);
router.post('/billing/vendors/:vendorId/status', billingController.updateVendorStatus);
router.post('/billing/vendors/:vendorId/tier', billingController.overrideVendorTier);
router.post('/billing/vendors/:vendorId/billing-date', billingController.updateVendorBillingDate);
// Billing Cycle
router.post('/billing/tenants/:tenantId/billing-cycle', billingController.updateTenantBillingCycle);
router.post('/billing/vendors/:vendorId/billing-cycle', billingController.updateVendorBillingCycle);

module.exports = router;
