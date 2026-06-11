const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth.middleware');
const { checkRole } = require('../middleware/rbac.middleware');

// Protect all routes below
router.use(verifyToken);

// Accessible by all authenticated users
router.get('/profile', async (req, res) => {
    try {
        const db = require('../db/pool');
        const result = await db.query(
            'SELECT id, name, email, role, tenant_id, vendor_id, status FROM users WHERE id = $1',
            [req.user.id]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'User not found' });
        }
        const u = result.rows[0];
        res.json({ 
            message: 'Profile data', 
            user: {
                id: u.id,
                name: u.name,
                email: u.email,
                role: u.role,
                tenantId: u.tenant_id,
                vendorId: u.vendor_id,
                status: u.status
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch profile' });
    }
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
