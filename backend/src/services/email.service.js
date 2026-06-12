const { Resend } = require('resend');
const db = require('../db/pool');

// Only initialize Resend if the API key is present (avoids crash in local dev)
const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

const FROM_EMAIL = 'StockSync <admin@stock-syncer.visibbu.com>';
const REPLY_TO = 'admin@stock-syncer.visibbu.com';

const logEmail = async (email, type, status, errorMessage = null) => {
    try {
        await db.query(
            'INSERT INTO email_logs (recipient_email, email_type, status, error_message) VALUES ($1, $2, $3, $4)',
            [email, type, status, errorMessage]
        );
    } catch (err) {
        console.error('Failed to log email to DB:', err);
    }
};

exports.sendInvitationEmail = async (email, role, token, companyName) => {
    const inviteLink = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/accept-invite?token=${token}`;
    const roleDisplay = role === 'VENDOR' ? 'Vendor' : 'Supermarket Staff';

    const htmlContent = `
        <h2>You've been invited to StockSync!</h2>
        <p>Hello,</p>
        <p>You have been invited to join <strong>${companyName}</strong> on StockSync as a <strong>${roleDisplay}</strong>.</p>
        <p>Please click the button below to accept your invitation and set up your account. This link expires in 72 hours.</p>
        <a href="${inviteLink}" style="display:inline-block;padding:10px 20px;background-color:#6366f1;color:white;text-decoration:none;border-radius:5px;">Accept Invitation</a>
        <p>If the button doesn't work, copy and paste this link into your browser:</p>
        <p>${inviteLink}</p>
        <hr />
        <p style="font-size:12px;color:#666;">
            If you didn't expect this invitation, you can safely ignore this email.<br/>
            <a href="${process.env.FRONTEND_URL || 'http://localhost:5173'}/unsubscribe">Unsubscribe</a> from future invitations.
        </p>
    `;

    const textContent = `
You've been invited to StockSync!

Hello,
You have been invited to join ${companyName} on StockSync as a ${roleDisplay}.

Please open this link in your browser to accept your invitation and set up your account. This link expires in 72 hours:
${inviteLink}

If you didn't expect this invitation, you can safely ignore this email.
Unsubscribe here: ${process.env.FRONTEND_URL || 'http://localhost:5173'}/unsubscribe
    `;

    try {
        if (!process.env.RESEND_API_KEY) {
            console.log('\n--- MOCK EMAIL ---');
            console.log(`To: ${email}`);
            console.log(textContent);
            console.log('------------------\n');
            await logEmail(email, 'INVITATION', 'mocked');
            return;
        }

        const data = await resend.emails.send({
            from: FROM_EMAIL,
            to: email,
            replyTo: REPLY_TO,
            subject: `Invitation to join StockSync: ${companyName}`,
            html: htmlContent,
            text: textContent
        });

        if (data.error) {
            throw new Error(data.error.message);
        }

        await logEmail(email, 'INVITATION', 'sent');
    } catch (error) {
        console.error('Resend Error:', error);
        await logEmail(email, 'INVITATION', 'failed', error.message);
        throw error;
    }
};

exports.sendAlertEmail = async (email, productName, quantity, threshold, companyName) => {
    const htmlContent = `
        <h2>Low Stock Alert</h2>
        <p>Hello,</p>
        <p>This is an automated alert from <strong>${companyName}</strong> via StockSync.</p>
        <p>The product <strong>${productName}</strong> is running low.</p>
        <ul>
            <li>Current Quantity: <strong>${quantity}</strong></li>
            <li>Restock Threshold: <strong>${threshold}</strong></li>
        </ul>
        <p>Please log in to your dashboard to acknowledge and process this alert.</p>
        <hr />
        <p style="font-size:12px;color:#666;">
            <a href="${process.env.FRONTEND_URL || 'http://localhost:5173'}/unsubscribe">Unsubscribe</a> from these alerts.
        </p>
    `;

    const textContent = `
Low Stock Alert

Hello,
This is an automated alert from ${companyName} via StockSync.

The product ${productName} is running low.
- Current Quantity: ${quantity}
- Restock Threshold: ${threshold}

Please log in to your dashboard to acknowledge and process this alert.

Unsubscribe here: ${process.env.FRONTEND_URL || 'http://localhost:5173'}/unsubscribe
    `;

    try {
        if (!process.env.RESEND_API_KEY) {
            console.log('\n--- MOCK EMAIL ---');
            console.log(`To: ${email}`);
            console.log(textContent);
            console.log('------------------\n');
            await logEmail(email, 'STOCK_ALERT', 'mocked');
            return;
        }

        const data = await resend.emails.send({
            from: FROM_EMAIL,
            to: email,
            replyTo: REPLY_TO,
            subject: `Low Stock Alert: ${productName} at ${companyName}`,
            html: htmlContent,
            text: textContent
        });

        if (data.error) throw new Error(data.error.message);
        await logEmail(email, 'STOCK_ALERT', 'sent');
    } catch (error) {
        console.error('Resend Error:', error);
        await logEmail(email, 'STOCK_ALERT', 'failed', error.message);
    }
};

exports.sendTierUpdateEmail = async (email, companyName, newTier, newFee) => {
    const feeFormatted = `₦${parseInt(newFee).toLocaleString()}`;
    const tierName = newTier.charAt(0).toUpperCase() + newTier.slice(1);
    
    const htmlContent = `
        <h2>Subscription Tier Update</h2>
        <p>Hello ${companyName},</p>
        <p>Your StockSync vendor subscription has been automatically updated based on your connected supermarkets.</p>
        <ul>
            <li><strong>New Tier:</strong> ${tierName}</li>
            <li><strong>New Monthly Fee:</strong> ${feeFormatted}</li>
        </ul>
        <p>This fee covers all your current active connections across the entire StockSync platform. You pay one fee, not per-supermarket.</p>
        <p>If you have any questions, please contact billing support.</p>
        <hr />
        <p style="font-size:12px;color:#666;">
            <a href="${process.env.FRONTEND_URL || 'http://localhost:5173'}/unsubscribe">Unsubscribe</a> from these alerts.
        </p>
    `;

    const textContent = `
Subscription Tier Update

Hello ${companyName},
Your StockSync vendor subscription has been automatically updated based on your connected supermarkets.

- New Tier: ${tierName}
- New Monthly Fee: ${feeFormatted}

This fee covers all your current active connections across the entire StockSync platform. You pay one fee, not per-supermarket.

If you have any questions, please contact billing support.

Unsubscribe here: ${process.env.FRONTEND_URL || 'http://localhost:5173'}/unsubscribe
    `;

    try {
        if (!process.env.RESEND_API_KEY) {
            console.log('\n--- MOCK TIER EMAIL ---');
            console.log(`To: ${email}`);
            console.log(textContent);
            console.log('-----------------------\n');
            await logEmail(email, 'TIER_UPDATE', 'mocked');
            return;
        }

        const data = await resend.emails.send({
            from: FROM_EMAIL,
            to: email,
            replyTo: REPLY_TO,
            subject: `StockSync Subscription Update: ${tierName} Tier`,
            html: htmlContent,
            text: textContent
        });

        if (data.error) throw new Error(data.error.message);
        await logEmail(email, 'TIER_UPDATE', 'sent');
    } catch (error) {
        console.error('Resend Error:', error);
        await logEmail(email, 'TIER_UPDATE', 'failed', error.message);
    }
};
