const Queue = require('bull');
const { sendAlertEmail, sendInvitationEmail } = require('../services/email.service');

const redisConfig = process.env.REDIS_URL 
    ? process.env.REDIS_URL 
    : { port: 6379, host: '127.0.0.1' };

const emailQueue = new Queue('email-queue', redisConfig);

// Worker to process email jobs
emailQueue.process(async (job) => {
    const { type, data } = job.data;
    
    if (type === 'INVITATION') {
        await sendInvitationEmail(data.email, data.role, data.token, data.companyName);
    } else if (type === 'STOCK_ALERT') {
        await sendAlertEmail(data.email, data.productName, data.quantity, data.threshold, data.companyName);
    } else if (type === 'DAILY_DIGEST') {
        // Daily digest logic (can be implemented in email.service.js later)
        console.log('Daily digest email not yet wired to Resend:', data);
    }
});

const queueAlertEmail = (vendorEmail, data) => {
    return emailQueue.add({
        type: 'STOCK_ALERT',
        data: {
            email: vendorEmail,
            productName: data.product_name,
            quantity: data.quantity,
            threshold: data.threshold,
            companyName: data.supermarket_name
        }
    }, { attempts: 3, backoff: 5000 });
};

const queueInvitationEmail = (email, role, token, companyName) => {
    return emailQueue.add({
        type: 'INVITATION',
        data: { email, role, token, companyName }
    }, { attempts: 3, backoff: 5000 });
};

const queueDigestEmail = (adminEmail, supermarketName, alerts) => {
    return emailQueue.add({
        type: 'DAILY_DIGEST',
        data: { email: adminEmail, supermarketName, alerts }
    }, { attempts: 3 });
};

module.exports = {
    emailQueue,
    queueAlertEmail,
    queueInvitationEmail,
    queueDigestEmail
};
