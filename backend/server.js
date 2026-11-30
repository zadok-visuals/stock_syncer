const express = require('express');
const cors = require('cors');
require('dotenv').config();

const authRoutes = require('./src/routes/auth.routes');
const userRoutes = require('./src/routes/user.routes');
const dashboardRoutes = require('./src/routes/dashboard.routes');
const productRoutes = require('./src/routes/product.routes');
const vendorRoutes = require('./src/routes/vendor.routes');
const staffRoutes = require('./src/routes/staff.routes');
const alertRoutes = require('./src/routes/alert.routes');
const vendorPortalRoutes = require('./src/routes/vendor-portal.routes');
const superAdminRoutes = require('./src/routes/super-admin.routes');
const invitationRoutes = require('./src/routes/invitation.routes');
const paymentRoutes = require('./src/routes/payment.routes');
const cronRoutes = require('./src/routes/cron.routes');
const importRoutes = require('./src/routes/import.routes');
const posRoutes = require('./src/routes/pos.routes');

// Init Cron Jobs
require('./src/jobs/cron');

const app = express();

// Middleware
const allowedOrigins = [
    'http://localhost:5173',
    process.env.FRONTEND_URL
].filter(Boolean);

app.use(cors({
    origin: (origin, callback) => {
        // Allow requests with no origin (mobile apps, curl, etc.)
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin) || origin.endsWith('.vercel.app')) {
            return callback(null, true);
        }
        callback(new Error('Not allowed by CORS'));
    },
    credentials: true
}));
app.use(express.json());

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/products', productRoutes);
app.use('/api/vendors', vendorRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/vendor-portal', vendorPortalRoutes);
app.use('/api/super-admin', superAdminRoutes);
app.use('/api/invitations', invitationRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/cron', cronRoutes);
app.use('/api/import', importRoutes);
app.use('/api/pos', posRoutes);

// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date() });
});

// Error handling
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Internal Server Error' });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});

// Triggering restart for .env changes
