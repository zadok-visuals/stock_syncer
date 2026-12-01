const jwt = require('jsonwebtoken');
const db = require('../db/pool');

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dev';

const verifyToken = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
        return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.split(' ')[1];

    jwt.verify(token, JWT_SECRET, async (err, decoded) => {
        if (err) {
            return res.status(403).json({ error: 'Failed to authenticate token' });
        }

        req.user = decoded;

        // A self-registered supermarket holds a perfectly valid token from the
        // moment it signs up, so approval has to be enforced here rather than
        // at login alone — otherwise a pending store could carry that token
        // straight into any protected route.
        if (decoded.role === 'SUPERMARKET_ADMIN' && decoded.tenantId) {
            try {
                const result = await db.query(
                    'SELECT approval_status FROM tenants WHERE tenant_id = $1',
                    [decoded.tenantId]
                );

                if (result.rows[0]?.approval_status === 'pending') {
                    return res.status(403).json({
                        error: 'Your account is pending approval. You will receive an email once it is activated.',
                        pendingApproval: true,
                    });
                }
            } catch (lookupErr) {
                // Fail closed: without a readable approval_status there is no
                // way to tell an approved store from a pending one.
                console.error('Approval status lookup failed:', lookupErr.message);
                return res.status(503).json({ error: 'Could not verify account status. Please try again.' });
            }
        }

        next();
    });
};

module.exports = { verifyToken };
