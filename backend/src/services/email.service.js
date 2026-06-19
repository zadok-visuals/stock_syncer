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
exports.sendLicenseReminderEmail = async (email, name, entityType, daysRemaining, expiresAt, isTrial = false) => {
    const renewUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/dashboard/billing`;
    const expiryDateStr = new Date(expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const entityLabel = entityType === 'vendor' ? 'vendor' : 'supermarket';
    const daysOverdue = daysRemaining < 0 ? Math.abs(daysRemaining) : 0;
    const planType = isTrial ? 'trial' : 'license';

    let subject, urgencyHtml, emailType;

    if (daysRemaining === 0) {
        subject = `Your StockSync ${planType} has expired today`;
        urgencyHtml = `<p style="color:#dc2626;font-weight:bold;">Your access may be restricted if payment is not received. ${isTrial ? 'Choose a plan' : 'Renew'} now to continue using StockSync without interruption.</p>`;
        emailType = isTrial ? 'TRIAL_ENDED' : 'LICENSE_EXPIRED_TODAY';
    } else if (daysRemaining < 0) {
        subject = `Action required: Your StockSync ${planType} is overdue`;
        urgencyHtml = `<p style="color:#dc2626;font-weight:bold;">Your ${planType} expired on ${expiryDateStr} and is now <strong>${daysOverdue} day${daysOverdue !== 1 ? 's' : ''}</strong> overdue. Please ${isTrial ? 'choose a plan' : 'renew'} immediately to restore full access.</p>`;
        emailType = isTrial ? 'TRIAL_OVERDUE' : 'LICENSE_OVERDUE';
    } else if (daysRemaining === 1) {
        subject = `Your StockSync ${planType} expires tomorrow`;
        urgencyHtml = `<p style="color:#d97706;font-weight:bold;">⚠️ Your ${entityLabel} ${planType} expires <strong>tomorrow</strong>. ${isTrial ? 'Choose a plan' : 'Renew'} now to avoid any service interruption.</p>`;
        emailType = isTrial ? 'TRIAL_EXPIRES_TOMORROW' : 'LICENSE_EXPIRES_TOMORROW';
    } else {
        subject = `Your StockSync ${planType} expires in ${daysRemaining} days`;
        urgencyHtml = `<p>Your ${entityLabel} ${planType} on StockSync will expire on <strong>${expiryDateStr}</strong>. To avoid any interruption to your service, please ${isTrial ? 'choose a plan' : 'renew'} before then.</p>`;
        emailType = isTrial ? `TRIAL_EXPIRES_IN_${daysRemaining}` : `LICENSE_EXPIRES_IN_${daysRemaining}`;
    }

    const html = `
        <h2>${subject}</h2>
        <p>Hi ${name},</p>
        ${urgencyHtml}
        <p>
            <a href="${renewUrl}" style="display:inline-block;padding:12px 24px;background-color:#5c3b8a;color:white;text-decoration:none;border-radius:6px;font-weight:bold;">
                ${isTrial ? 'Choose a Plan' : 'Renew Now'}
            </a>
        </p>
        <hr />
        <p style="font-size:12px;color:#666;">
            <a href="${process.env.FRONTEND_URL || 'http://localhost:5173'}/unsubscribe">Unsubscribe</a> from billing reminders.
        </p>
    `;

    const bodyText = daysRemaining < 0
        ? `Your ${planType} expired on ${expiryDateStr} and is now ${daysOverdue} day(s) overdue. ${isTrial ? 'Choose a plan' : 'Renew'} immediately at: ${renewUrl}`
        : `Your ${entityLabel} ${planType} expires on ${expiryDateStr}. ${isTrial ? 'Choose a plan' : 'Renew'} at: ${renewUrl}`;

    const text = `${subject}\n\nHi ${name},\n\n${bodyText}\n\nUnsubscribe: ${process.env.FRONTEND_URL || 'http://localhost:5173'}/unsubscribe`;

    await sendEmail(email, subject, html, text, emailType);
};

// ─── Welcome / Payment Confirmation ──────────────────────────────────────────

exports.sendWelcomeEmail = async (email, name, entityType) => {
    const dashboardUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/dashboard`;
    const entityLabel = entityType === 'vendor' ? 'vendor' : 'supermarket';
    const subject = 'Welcome to StockSync — your plan is now active';
    
    const html = `
        <h2>Welcome to StockSync!</h2>
        <p>Hi ${name},</p>
        <p>Your payment has been received and your ${entityLabel} plan is now fully active.</p>
        <p>You now have uninterrupted access to all platform features.</p>
        <p>
            <a href="${dashboardUrl}" style="display:inline-block;padding:12px 24px;background-color:#16a34a;color:white;text-decoration:none;border-radius:6px;font-weight:bold;">
                Go to Dashboard
            </a>
        </p>
    `;

    const text = `Welcome to StockSync!\n\nHi ${name},\nYour payment has been received and your ${entityLabel} plan is now active.\n\nGo to Dashboard: ${dashboardUrl}`;

    await sendEmail(email, subject, html, text, 'WELCOME_EMAIL');
};

// ─── Trial Granted ───────────────────────────────────────────────────────────

exports.sendTrialGrantedEmail = async (email, name, entityType) => {
    const dashboardUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/dashboard`;
    const subject = "You've been granted a free trial on StockSync";
    
    const html = `
        <h2>Your Trial is Active</h2>
        <p>Hi ${name},</p>
        <p>We've activated a 14-day free trial on your account.</p>
        <p>You can now explore all the features StockSync has to offer without any restrictions during this period.</p>
        <p>
            <a href="${dashboardUrl}" style="display:inline-block;padding:12px 24px;background-color:#5c3b8a;color:white;text-decoration:none;border-radius:6px;font-weight:bold;">
                Get Started
            </a>
        </p>
    `;

    const text = `Your Trial is Active\n\nHi ${name},\nWe've activated a 14-day free trial on your account.\n\nGet Started: ${dashboardUrl}`;

    await sendEmail(email, subject, html, text, 'TRIAL_GRANTED');
};

// ─── Plan Switch Confirmation ─────────────────────────────────────────────────

exports.sendPlanSwitchRequestedEmail = async (email, name, currentCycle, newCycle, effectiveDate) => {
    const billingUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/dashboard/billing`;
    const effectiveDateStr = new Date(effectiveDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const subject = `Your plan switch to ${newCycle} billing has been scheduled`;

    const html = `
        <h2>Plan Switch Scheduled</h2>
        <p>Hi ${name},</p>
        <p>We've received your request to switch from <strong>${currentCycle}</strong> billing to <strong>${newCycle}</strong> billing.</p>
        <p>This switch will take effect automatically on <strong>${effectiveDateStr}</strong> when your current plan ends.</p>
        <p>If you change your mind before then, you can cancel this switch from your <a href="${billingUrl}">billing page</a>.</p>
        <hr />
        <p style="font-size:12px;color:#666;">
            <a href="${process.env.FRONTEND_URL || 'http://localhost:5173'}/unsubscribe">Unsubscribe</a> from billing notifications.
        </p>
    `;

    const text = `Plan Switch Scheduled\n\nHi ${name},\nYour switch from ${currentCycle} to ${newCycle} billing is scheduled for ${effectiveDateStr}.\n\nManage this at: ${billingUrl}`;

    await sendEmail(email, subject, html, text, 'PLAN_SWITCH_REQUESTED');
};

exports.sendPlanSwitchAppliedEmail = async (email, name, newCycle, newExpiry, amount) => {
    const billingUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/dashboard/billing`;
    const expiryStr = new Date(newExpiry).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const subject = `Your plan has switched to ${newCycle} billing`;

    const html = `
        <h2>Plan Switch Complete</h2>
        <p>Hi ${name},</p>
        <p>Your StockSync plan has switched to <strong>${newCycle}</strong> billing as requested.</p>
        <ul>
            <li><strong>New billing cycle:</strong> ${newCycle.charAt(0).toUpperCase() + newCycle.slice(1)}</li>
            <li><strong>Next billing date:</strong> ${expiryStr}</li>
            ${amount ? `<li><strong>Amount due:</strong> ₦${parseInt(amount).toLocaleString()}</li>` : ''}
        </ul>
        <p>
            <a href="${billingUrl}" style="display:inline-block;padding:12px 24px;background-color:#16a34a;color:white;text-decoration:none;border-radius:6px;font-weight:bold;">
                View Billing
            </a>
        </p>
    `;

    const text = `Plan Switch Complete\n\nHi ${name},\nYour plan has switched to ${newCycle} billing. Next billing date: ${expiryStr}.\n\nView billing: ${billingUrl}`;

    await sendEmail(email, subject, html, text, 'PLAN_SWITCH_APPLIED');
};

// ─── Auto-Renewal Emails ──────────────────────────────────────────────────────

exports.sendAutoRenewWarningEmail = async (email, name, renewDate, amount, cardLastFour, cycle) => {
    const billingUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/dashboard/billing`;
    const renewDateStr = new Date(renewDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const subject = `Your StockSync plan auto-renews on ${renewDateStr}`;

    const html = `
        <h2>Upcoming Auto-Renewal</h2>
        <p>Hi ${name},</p>
        <p>This is a heads-up that your StockSync <strong>${cycle}</strong> plan will automatically renew in the next few days.</p>
        <ul>
            <li><strong>Renewal date:</strong> ${renewDateStr}</li>
            <li><strong>Amount to be charged:</strong> ₦${parseInt(amount).toLocaleString()}</li>
            <li><strong>Card:</strong> Ending in ${cardLastFour}</li>
        </ul>
        <p>If you'd like to update your card or turn off auto-renewal before this charge, you can do so from your billing page.</p>
        <p>
            <a href="${billingUrl}" style="display:inline-block;padding:12px 24px;background-color:#5c3b8a;color:white;text-decoration:none;border-radius:6px;font-weight:bold;">
                Manage Billing
            </a>
        </p>
        <hr />
        <p style="font-size:12px;color:#666;">
            <a href="${process.env.FRONTEND_URL || 'http://localhost:5173'}/unsubscribe">Unsubscribe</a> from billing notifications.
        </p>
    `;

    const text = `Upcoming Auto-Renewal\n\nHi ${name},\nYour ${cycle} plan will auto-renew on ${renewDateStr}.\nAmount: ₦${parseInt(amount).toLocaleString()}\nCard: ending in ${cardLastFour}\n\nManage billing: ${billingUrl}`;

    await sendEmail(email, subject, html, text, 'AUTO_RENEW_WARNING');
};

exports.sendAutoRenewReceiptEmail = async (email, name, amount, newExpiry, cycle, cardLastFour) => {
    const billingUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/dashboard/billing`;
    const expiryStr = new Date(newExpiry).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const subject = `Your StockSync ${cycle} plan has been renewed`;

    const html = `
        <h2>Auto-Renewal Successful</h2>
        <p>Hi ${name},</p>
        <p>Your StockSync <strong>${cycle}</strong> plan has been automatically renewed. Here are your details:</p>
        <ul>
            <li><strong>Amount charged:</strong> ₦${parseInt(amount).toLocaleString()}</li>
            <li><strong>Card used:</strong> Ending in ${cardLastFour}</li>
            <li><strong>Next renewal date:</strong> ${expiryStr}</li>
        </ul>
        <p>
            <a href="${billingUrl}" style="display:inline-block;padding:12px 24px;background-color:#16a34a;color:white;text-decoration:none;border-radius:6px;font-weight:bold;">
                View Billing
            </a>
        </p>
    `;

    const text = `Auto-Renewal Successful\n\nHi ${name},\nYour ${cycle} plan was renewed for ₦${parseInt(amount).toLocaleString()} (card ending in ${cardLastFour}).\nNext renewal: ${expiryStr}\n\nView billing: ${billingUrl}`;

    await sendEmail(email, subject, html, text, 'AUTO_RENEW_RECEIPT');
};

exports.sendAutoRenewFailedEmail = async (email, name, amount, cardLastFour) => {
    const billingUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/dashboard/billing`;
    const subject = `Action required: Auto-renewal failed for your StockSync plan`;

    const html = `
        <h2>Auto-Renewal Failed</h2>
        <p>Hi ${name},</p>
        <p>We were unable to automatically renew your StockSync plan.</p>
        <ul>
            <li><strong>Amount:</strong> ₦${parseInt(amount).toLocaleString()}</li>
            <li><strong>Card:</strong> Ending in ${cardLastFour}</li>
            <li><strong>Reason:</strong> Payment was declined by your bank</li>
        </ul>
        <p><strong>Auto-renewal has been turned off</strong> to prevent repeated failed charges. Your access will remain active until your current license expires.</p>
        <p>Please update your payment method or renew manually to avoid losing access.</p>
        <p>
            <a href="${billingUrl}" style="display:inline-block;padding:12px 24px;background-color:#dc2626;color:white;text-decoration:none;border-radius:6px;font-weight:bold;">
                Update Payment Method
            </a>
        </p>
        <hr />
        <p style="font-size:12px;color:#666;">
            <a href="${process.env.FRONTEND_URL || 'http://localhost:5173'}/unsubscribe">Unsubscribe</a> from billing notifications.
        </p>
    `;

    const text = `Auto-Renewal Failed\n\nHi ${name},\nWe couldn't charge ₦${parseInt(amount).toLocaleString()} to your card ending in ${cardLastFour}.\nAuto-renewal has been turned off. Please renew manually.\n\nUpdate Payment: ${billingUrl}`;

    await sendEmail(email, subject, html, text, 'AUTO_RENEW_FAILED');
};

