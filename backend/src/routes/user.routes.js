const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth.middleware');
const { checkRole } = require('../middleware/rbac.middleware');

// Protect all routes below
router.use(verifyToken);

// Accessible by all authenticated users
router.get('/profile', (req, res) => {
    res.json({ message: 'Profile data', user: req.user });
});

// Accessible ONLY by SUPER_ADMIN
router.get('/admin-dashboard', checkRole(['SUPER_ADMIN']), (req, res) => {
    res.json({ message: 'Welcome to Super Admin Dashboard' });
});

// Accessible by SUPER_ADMIN and SUPERMARKET_ADMIN
router.get('/supermarket-admin', checkRole(['SUPER_ADMIN', 'SUPERMARKET_ADMIN']), (req, res) => {
    res.json({ message: 'Welcome to Supermarket Admin Dashboard' });
});

// Accessible by SUPER_ADMIN, SUPERMARKET_ADMIN, and SUPERMARKET_STAFF
router.get('/staff', checkRole(['SUPER_ADMIN', 'SUPERMARKET_ADMIN', 'SUPERMARKET_STAFF']), (req, res) => {
    res.json({ message: 'Welcome to Staff Dashboard' });
});

// Accessible by VENDOR only
router.get('/vendor-dashboard', checkRole(['VENDOR']), (req, res) => {
    res.json({ message: 'Welcome to Vendor Dashboard' });
});

module.exports = router;
