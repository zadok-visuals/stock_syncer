const { Resend } = require('resend');
const db = require('../db/pool');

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

const sendEmail = async (to, subject, html, text, type) => {
    try {
        if (!process.env.RESEND_API_KEY) {
            console.log(`\n--- MOCK EMAIL [${type}] ---`);
            console.log(`To: ${to}\nSubject: ${subject}\n${text}`);
            console.log('----------------------------\n');
            await logEmail(to, type, 'mocked');
            return;
        }
        const data = await resend.emails.send({ from: FROM_EMAIL, to, replyTo: REPLY_TO, subject, html, text });
        if (data.error) throw new Error(data.error.message);
        await logEmail(to, type, 'sent');
    } catch (error) {
        console.error(`Resend Error [${type}]:`, error);
        await logEmail(to, type, 'failed', error.message);
        throw error;
    }
};

// ─── Invitation ───────────────────────────────────────────────────────────────

exports.sendInvitationEmail = async (email, role, token, companyName) => {
    const inviteLink = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/accept-invite?token=${token}`;
    const roleDisplay = role === 'VENDOR' ? 'Vendor' : 'Supermarket Staff';

    const html = `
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

    const text = `You've been invited to StockSync!\n\nHello,\nYou have been invited to join ${companyName} on StockSync as a ${roleDisplay}.\n\nAccept your invitation: ${inviteLink}\n\nThis link expires in 72 hours.\n\nIf you didn't expect this invitation, you can safely ignore this email.\nUnsubscribe: ${process.env.FRONTEND_URL || 'http://localhost:5173'}/unsubscribe`;

    await sendEmail(email, `Invitation to join StockSync: ${companyName}`, html, text, 'INVITATION');
};

// ─── Low Stock Alert ──────────────────────────────────────────────────────────

exports.sendAlertEmail = async (email, productName, quantity, threshold, companyName) => {
    const html = `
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

    const text = `Low Stock Alert\n\nHello,\nThis is an automated alert from ${companyName} via StockSync.\n\nThe product ${productName} is running low.\n- Current Quantity: ${quantity}\n- Restock Threshold: ${threshold}\n\nPlease log in to your dashboard to acknowledge and process this alert.\n\nUnsubscribe: ${process.env.FRONTEND_URL || 'http://localhost:5173'}/unsubscribe`;

    await sendEmail(email, `Low Stock Alert: ${productName} at ${companyName}`, html, text, 'STOCK_ALERT');
};

// ─── Tier Update ─────────────────────────────────────────────────────────────

exports.sendTierUpdateEmail = async (email, companyName, newTier, newFee) => {
    const feeFormatted = `₦${parseInt(newFee).toLocaleString()}`;
    const tierName = newTier.charAt(0).toUpperCase() + newTier.slice(1);

    const html = `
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

    const text = `Subscription Tier Update\n\nHello ${companyName},\nYour StockSync vendor subscription has been automatically updated.\n\n- New Tier: ${tierName}\n- New Monthly Fee: ${feeFormatted}\n\nUnsubscribe: ${process.env.FRONTEND_URL || 'http://localhost:5173'}/unsubscribe`;

    await sendEmail(email, `StockSync Subscription Update: ${tierName} Tier`, html, text, 'TIER_UPDATE');
};

// ─── License Expiry Reminder ─────────────────────────────────────────────────

/**
 * Send a license expiry / overdue reminder.
 * @param {string} email
 * @param {string} name  - person or company display name
 * @param {'supermarket'|'vendor'} entityType
 * @param {number} daysRemaining  - negative = overdue
 * @param {Date|string} expiresAt
 */
exports.sendLicenseReminderEmail = async (email, name, entityType, daysRemaining, expiresAt) => {
    const renewUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/dashboard/billing`;
    const expiryDateStr = new Date(expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const entityLabel = entityType === 'vendor' ? 'vendor' : 'supermarket';
    const daysOverdue = daysRemaining < 0 ? Math.abs(daysRemaining) : 0;

    let subject, urgencyHtml, emailType;

    if (daysRemaining === 0) {
        subject = 'Your StockSync license has expired today';
        urgencyHtml = `<p style="color:#dc2626;font-weight:bold;">Your access may be restricted if payment is not received. Renew now to continue using StockSync without interruption.</p>`;
        emailType = 'LICENSE_EXPIRED_TODAY';
    } else if (daysRemaining < 0) {
        subject = `Action required: Your StockSync license is overdue`;
        urgencyHtml = `<p style="color:#dc2626;font-weight:bold;">Your license expired on ${expiryDateStr} and is now <strong>${daysOverdue} day${daysOverdue !== 1 ? 's' : ''}</strong> overdue. Please renew immediately to restore full access.</p>`;
        emailType = 'LICENSE_OVERDUE';
    } else if (daysRemaining === 1) {
        subject = 'Your StockSync license expires tomorrow';
        urgencyHtml = `<p style="color:#d97706;font-weight:bold;">⚠️ Your ${entityLabel} license expires <strong>tomorrow</strong>. Renew now to avoid any service interruption.</p>`;
        emailType = 'LICENSE_EXPIRES_TOMORROW';
    } else {
        subject = `Your StockSync license expires in ${daysRemaining} days`;
        urgencyHtml = `<p>Your ${entityLabel} license on StockSync will expire on <strong>${expiryDateStr}</strong>. To avoid any interruption to your service, please renew before then.</p>`;
        emailType = `LICENSE_EXPIRES_IN_${daysRemaining}`;
    }

    const html = `
        <h2>${subject}</h2>
        <p>Hi ${name},</p>
        ${urgencyHtml}
        <p>
            <a href="${renewUrl}" style="display:inline-block;padding:12px 24px;background-color:#5c3b8a;color:white;text-decoration:none;border-radius:6px;font-weight:bold;">
                Renew Now
            </a>
        </p>
        <hr />
        <p style="font-size:12px;color:#666;">
            <a href="${process.env.FRONTEND_URL || 'http://localhost:5173'}/unsubscribe">Unsubscribe</a> from billing reminders.
        </p>
    `;

    const bodyText = daysRemaining < 0
        ? `Your license expired on ${expiryDateStr} and is now ${daysOverdue} day(s) overdue. Renew immediately at: ${renewUrl}`
        : `Your ${entityLabel} license expires on ${expiryDateStr}. Renew at: ${renewUrl}`;

    const text = `${subject}\n\nHi ${name},\n\n${bodyText}\n\nUnsubscribe: ${process.env.FRONTEND_URL || 'http://localhost:5173'}/unsubscribe`;

    await sendEmail(email, subject, html, text, emailType);
};
