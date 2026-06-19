const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/payment.controller');
const { verifyToken } = require('../middleware/auth.middleware');

// Public webhook route (requires no JWT token, relies on headers)
router.post('/webhook', paymentController.webhook);

// Protected routes
router.use(verifyToken);
router.post('/initiate', paymentController.initiatePayment);
router.post('/verify', paymentController.verifyPayment);
router.post('/auto-renew', paymentController.toggleAutoRenew);
router.post('/remove-card', paymentController.removeSavedCard);

module.exports = router;
