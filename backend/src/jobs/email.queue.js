const { sendAlertEmail, sendInvitationEmail } = require('../services/email.service');

const queueAlertEmail = async (vendorEmail, data) => {
    try {
        await sendAlertEmail(
            vendorEmail, 
            data.product_name, 
            data.quantity, 
            data.threshold, 
            data.supermarket_name
        );
    } catch (err) {
        console.error('Failed to send alert email:', err);
    }
};

const queueInvitationEmail = async (email, role, token, companyName) => {
    try {
        await sendInvitationEmail(email, role, token, companyName);
    } catch (err) {
        console.error('Failed to send invitation email:', err);
    }
};

const queueDigestEmail = async (adminEmail, supermarketName, alerts) => {
    console.log('Daily digest email not yet wired to Resend:', { adminEmail, supermarketName, alerts });
};

module.exports = {
    queueAlertEmail,
    queueInvitationEmail,
    queueDigestEmail
};
