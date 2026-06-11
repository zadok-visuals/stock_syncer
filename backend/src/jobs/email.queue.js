const Queue = require('bull');
const nodemailer = require('nodemailer');

// Setup Bull Queue connecting to Redis
// Uses REDIS_URL env var in production (Upstash), falls back to localhost for dev
const redisConfig = process.env.REDIS_URL 
    ? process.env.REDIS_URL 
    : { port: 6379, host: '127.0.0.1' };

const emailQueue = new Queue('email-queue', {
    redis: redisConfig
});

// Configure Nodemailer (mock transport for dev, easily swappable with SendGrid/Mailgun)
// For a real SendGrid setup, use nodemailer-sendgrid-transport or just SMTP credentials
const transporter = nodemailer.createTransport({
    streamTransport: true,
    newline: 'unix',
    buffer: true
});

// Worker to process email jobs
emailQueue.process(async (job) => {
    const { to, subject, html, type } = job.data;
    
    console.log(`[Queue] Processing ${type} email to ${to}...`);

    try {
        const info = await transporter.sendMail({
            from: '"StockSync Alerts" <no-reply@stocksync.com>',
            to,
            subject,
            html
        });
        
        console.log(`[Queue] Email successfully simulated! Payload: \n${info.message.toString()}`);
        return { success: true, messageId: info.messageId };
    } catch (err) {
        console.error(`[Queue] Failed to send email to ${to}`, err);
        throw err;
    }
});

// Helper to queue an alert email
const queueAlertEmail = (vendorEmail, data) => {
    return emailQueue.add({
        type: 'STOCK_ALERT',
        to: vendorEmail,
        subject: `⚠️ Stock Alert: ${data.product_name} at ${data.supermarket_name}`,
        html: `
            <h2>Stock Level Alert</h2>
            <p><strong>Supermarket:</strong> ${data.supermarket_name}</p>
            <p><strong>Product:</strong> ${data.product_name}</p>
            <p><strong>Current Stock:</strong> <span style="color:red">${data.quantity}</span></p>
            <p><strong>Threshold:</strong> ${data.threshold}</p>
            <br/>
            <p>Please log into your <a href="http://localhost:5173/login">Vendor Portal</a> to acknowledge this alert and schedule a delivery.</p>
        `
    }, { attempts: 3, backoff: 5000 });
};

const queueDigestEmail = (adminEmail, supermarketName, alerts) => {
    const listHtml = alerts.map(a => `<li>${a.product_name} (Vendor: ${a.vendor_name}) - Stock: ${a.current_stock}</li>`).join('');
    return emailQueue.add({
        type: 'DAILY_DIGEST',
        to: adminEmail,
        subject: `📅 Daily Alert Digest - ${supermarketName}`,
        html: `
            <h2>Unacknowledged Alerts Digest</h2>
            <p>The following alerts still require attention:</p>
            <ul>${listHtml}</ul>
            <p>Please review them in your <a href="http://localhost:5173/dashboard/alerts">Admin Dashboard</a>.</p>
        `
    }, { attempts: 3 });
};

module.exports = {
    emailQueue,
    queueAlertEmail,
    queueDigestEmail
};
