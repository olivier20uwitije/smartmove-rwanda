import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

const SMTP_TIMEOUTS = Object.freeze({
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 20_000,
});

const EMAIL_FAILURE_MESSAGES = Object.freeze({
  EMAIL_NOT_CONFIGURED: 'Email delivery is not configured on the server.',
  MISSING_RECIPIENT: 'The invitation does not have a valid recipient email address.',
  SMTP_AUTH_FAILED: 'The email server rejected the configured credentials.',
  SMTP_CONNECTION_FAILED: 'The email server could not be reached.',
  RECIPIENT_REJECTED: 'The email server rejected the recipient address.',
  EMAIL_SEND_FAILED: 'The email provider did not accept the invitation message.',
});

let cachedTransport = null;
let cachedTransportKey = '';

function classifyEmailError(error) {
  const code = String(error?.code || '').toUpperCase();
  const responseCode = Number(error?.responseCode || 0);

  if (code === 'EAUTH' || responseCode === 535) return 'SMTP_AUTH_FAILED';
  if (['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS', 'ECONNREFUSED', 'ABORTERROR'].includes(code)) {
    return 'SMTP_CONNECTION_FAILED';
  }
  if (code === 'ERESEND') {
    if ([401, 403].includes(responseCode)) return 'SMTP_AUTH_FAILED';
    if ([400, 422].includes(responseCode)) return 'RECIPIENT_REJECTED';
    return 'EMAIL_SEND_FAILED';
  }
  if (code === 'EENVELOPE' || code === 'EMESSAGE') return 'RECIPIENT_REJECTED';
  return 'EMAIL_SEND_FAILED';
}

function failureResult(reason, extra = {}) {
  return {
    attempted: extra.attempted ?? false,
    sent: false,
    reason,
    safeMessage: EMAIL_FAILURE_MESSAGES[reason] || EMAIL_FAILURE_MESSAGES.EMAIL_SEND_FAILED,
    ...extra,
  };
}

function getSmtpConfig() {
  const missing = [];

  if (!env.SMTP_HOST) missing.push('SMTP_HOST');
  if (!env.SMTP_USER) missing.push('SMTP_USER');
  if (!env.SMTP_PASS) missing.push('SMTP_PASS');
  if (!env.EMAIL_FROM) missing.push('EMAIL_FROM');

  return {
    configured: missing.length === 0,
    missing,
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    user: env.SMTP_USER,
    pass: String(env.SMTP_PASS || '').replace(/\s+/g, ''),
    from: env.EMAIL_FROM,
    replyTo: env.EMAIL_REPLY_TO || env.SMTP_USER,
  };
}

function getResendConfig() {
  return {
    configured: Boolean(env.RESEND_API_KEY),
    key: env.RESEND_API_KEY,
    from: env.EMAIL_FROM || 'SmartMove Rwanda <onboarding@resend.dev>',
    replyTo: env.EMAIL_REPLY_TO || undefined,
  };
}

function activeProvider() {
  if (env.RESEND_API_KEY) return 'resend';
  if (getSmtpConfig().configured) return 'smtp';
  return null;
}

export function getEmailConfigurationStatus() {
  const provider = activeProvider();
  if (provider) return { configured: true, missing: [], provider };

  return { configured: false, missing: getSmtpConfig().missing, provider: null };
}

export function isEmailConfigured() {
  return activeProvider() !== null;
}

function emailSenderInfo() {
  if (env.RESEND_API_KEY) {
    const config = getResendConfig();
    return { from: config.from, replyTo: config.replyTo };
  }

  const config = getSmtpConfig();
  return { from: config.from, replyTo: config.replyTo };
}

function getTransporter() {
  const config = getSmtpConfig();

  if (!config.configured) {
    return null;
  }

  const key = [config.host, config.port, config.secure, config.user].join('|');

  if (cachedTransport && cachedTransportKey === key) {
    return cachedTransport;
  }

  cachedTransportKey = key;
  cachedTransport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: {
      user: config.user,
      pass: config.pass,
    },
    ...SMTP_TIMEOUTS,
  });

  return cachedTransport;
}

async function sendViaResend({ from, replyTo, to, subject, text, html }) {
  const recipients = Array.isArray(to) ? to : [to];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: recipients,
        subject,
        html,
        text,
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
      signal: controller.signal,
    });

    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      const error = new Error(payload?.message || `Resend API error (${response.status})`);
      error.code = 'ERESEND';
      error.responseCode = response.status;
      throw error;
    }

    return { messageId: payload.id, accepted: recipients, rejected: [] };
  } finally {
    clearTimeout(timer);
  }
}

async function deliverMail({ to, subject, text, html }) {
  const provider = activeProvider();

  if (!provider) {
    const error = new Error('Email delivery is not configured on the server.');
    error.code = 'ENOTCONFIGURED';
    throw error;
  }

  const { from, replyTo } = emailSenderInfo();

  if (provider === 'resend') {
    return sendViaResend({ from, replyTo, to, subject, text, html });
  }

  const transporter = getTransporter();
  return transporter.sendMail({ from, replyTo, to, subject, text, html });
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function buildInvitationLink({ registerPath, token }) {
  const baseUrl = String(env.FRONTEND_URL || '').replace(/\/+$/, '');
  const path = String(registerPath || '/register/staff-invitation');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${baseUrl}${normalizedPath}?token=${encodeURIComponent(token)}`;
}

function formatExpiry(expiresAt) {
  const date = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);

  if (Number.isNaN(date.getTime())) {
    return 'in 72 hours';
  }

  return date.toLocaleString('en-RW', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Kigali',
  });
}

function formatDateTime(value) {
  const date = value instanceof Date ? value : new Date(value || Date.now());
  if (Number.isNaN(date.getTime())) return 'N/A';
  return date.toLocaleString('en-RW', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Kigali',
  });
}

function buildBrandedEmail({ title, intro, lines = [], ctaLabel, ctaUrl, footer }) {
  const safeLines = lines.filter(Boolean);
  const text = [
    title,
    '',
    intro,
    '',
    ...safeLines,
    ...(ctaUrl ? ['', `${ctaLabel || 'Open SmartMove'}: ${ctaUrl}`] : []),
    '',
    footer || 'SmartMove Rwanda',
  ].join('\n');

  const detailHtml = safeLines
    .map((line) => `<li style="margin:0 0 8px;">${escapeHtml(line)}</li>`)
    .join('');
  const ctaHtml = ctaUrl
    ? `<p style="margin:20px 0 0;">
        <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#FF6A00;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px;">
          ${escapeHtml(ctaLabel || 'Open SmartMove')}
        </a>
      </p>`
    : '';

  const html = `
    <div style="background:#F5F7FA;padding:24px;font-family:Arial,sans-serif;color:#172B4D;">
      <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #E8ECF1;border-radius:16px;overflow:hidden;">
        <div style="background:linear-gradient(135deg,#172B4D,#FF6A00);padding:24px;">
          <p style="margin:0;color:#FFD7BF;font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;">SmartMove Rwanda</p>
          <h2 style="margin:10px 0 0;color:#ffffff;font-size:24px;line-height:1.3;">${escapeHtml(title)}</h2>
        </div>
        <div style="padding:24px;">
          <p style="margin:0 0 16px;line-height:1.7;">${escapeHtml(intro)}</p>
          ${detailHtml ? `<ul style="margin:0;padding-left:20px;line-height:1.7;color:#334155;">${detailHtml}</ul>` : ''}
          ${ctaHtml}
          <p style="margin:24px 0 0;font-size:13px;color:#64748b;line-height:1.7;">${escapeHtml(
            footer || 'If you did not expect this message, you can safely ignore it.',
          )}</p>
        </div>
      </div>
    </div>
  `.trim();

  return { text, html };
}

export async function sendAppEmail({ to, subject, title, intro, lines, ctaLabel, ctaUrl, footer }) {
  const { configured, missing } = getEmailConfigurationStatus();
  if (!configured) {
    logger.warn('App email not sent because email delivery is not configured', { missing, subject });
    return failureResult('EMAIL_NOT_CONFIGURED', { missing });
  }
  if (!to) return failureResult('MISSING_RECIPIENT');

  const content = buildBrandedEmail({ title: title || subject, intro, lines, ctaLabel, ctaUrl, footer });

  try {
    const info = await deliverMail({ to, subject, ...content });
    const accepted = Array.isArray(info.accepted) ? info.accepted.length : 0;
    if (!accepted) return failureResult('RECIPIENT_REJECTED', { attempted: true });
    return { attempted: true, sent: true, messageId: info.messageId, accepted };
  } catch (error) {
    const reason = classifyEmailError(error);
    logger.error('App email delivery failed', { reason, code: error.code, responseCode: error.responseCode, subject });
    return failureResult(reason, { attempted: true });
  }
}

function buildInvitationMessage({
  inviteeName,
  inviteeEmail,
  roleLabel,
  companyName,
  invitedByName,
  expiresAt,
  link,
}) {
  const companyLine = companyName ? ` at ${companyName}` : '';
  const inviterLine = invitedByName ? `${invitedByName} has invited you` : 'You have been invited';
  const expiry = formatExpiry(expiresAt);
  const recipientLabel = inviteeName || inviteeEmail || 'there';
  const greeting = `Hello ${recipientLabel},`;
  const subject = `You're invited to join SmartMove Rwanda as ${roleLabel}`;

  const text = [
    greeting,
    '',
    `${inviterLine} to join SmartMove Rwanda as ${roleLabel}${companyLine}.`,
    '',
    'Accept your invitation by opening this link:',
    link,
    '',
    `This invitation link is single-use and expires on ${expiry}.`,
    'If you were not expecting this invitation, you can safely ignore this email.',
    '',
    'SmartMove Rwanda',
  ].join('\n');

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#17324d;max-width:600px;margin:0 auto;padding:24px;">
      <h2 style="margin:0 0 16px;color:#0f5132;">SmartMove Rwanda</h2>
      <p style="margin:0 0 12px;">${escapeHtml(greeting)}</p>
      <p style="margin:0 0 16px;">
        ${escapeHtml(inviterLine)} to join SmartMove Rwanda as
        <strong>${escapeHtml(roleLabel)}</strong>${escapeHtml(companyLine)}.
      </p>
      <p style="margin:0 0 20px;">
        <a href="${escapeHtml(link)}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:8px;">
          Accept invitation
        </a>
      </p>
      <p style="margin:0 0 12px;font-size:14px;color:#4b5563;">
        This invitation link is single-use and expires on ${escapeHtml(expiry)}.
      </p>
      <p style="margin:0 0 20px;font-size:14px;color:#4b5563;">
        If you were not expecting this invitation, you can safely ignore this email.
      </p>
      <p style="margin:0;font-size:13px;color:#6b7280;">SmartMove Rwanda</p>
    </div>
  `.trim();

  return { subject, text, html };
}

export async function verifyEmailTransport() {
  const provider = activeProvider();

  if (!provider) {
    return { ok: false, reason: 'EMAIL_NOT_CONFIGURED', missing: getSmtpConfig().missing };
  }

  if (provider === 'resend') {
    return { ok: true, provider: 'resend' };
  }

  const transporter = getTransporter();

  try {
    await transporter.verify();
    return { ok: true, provider: 'smtp' };
  } catch (error) {
    const reason = classifyEmailError(error);
    logger.error('SMTP connection verification failed', {
      reason,
      code: error.code,
      responseCode: error.responseCode,
    });
    return {
      ok: false,
      reason,
      safeMessage: EMAIL_FAILURE_MESSAGES[reason],
    };
  }
}

export async function sendStaffInvitationEmail({
  to,
  inviteeName,
  roleLabel,
  companyName,
  invitedByName,
  registerPath,
  token,
  expiresAt,
}) {
  const { configured, missing } = getEmailConfigurationStatus();

  if (!configured) {
    logger.warn('Invitation email was not sent because email delivery is not configured', {
      missing,
    });
    return failureResult('EMAIL_NOT_CONFIGURED', { missing });
  }

  if (!to) {
    return failureResult('MISSING_RECIPIENT');
  }

  const link = buildInvitationLink({ registerPath, token });
  const message = buildInvitationMessage({
    inviteeName,
    inviteeEmail: to,
    roleLabel: roleLabel || 'staff member',
    companyName,
    invitedByName,
    expiresAt,
    link,
  });

  try {
    const info = await deliverMail({ to, ...message });

    const accepted = Array.isArray(info.accepted) ? info.accepted.length : 0;

    if (!accepted) {
      logger.error('Invitation email was rejected by the provider', {
        rejectedCount: Array.isArray(info.rejected) ? info.rejected.length : 0,
      });
      return failureResult('RECIPIENT_REJECTED', { attempted: true });
    }

    logger.info('Invitation email accepted by provider', {
      messageId: info.messageId,
      accepted,
    });

    return {
      attempted: true,
      sent: true,
      messageId: info.messageId,
      accepted,
    };
  } catch (error) {
    const reason = classifyEmailError(error);
    logger.error('Invitation email delivery failed', {
      reason,
      code: error.code,
      responseCode: error.responseCode,
      command: error.command,
    });
    return failureResult(reason, { attempted: true });
  }
}

export async function sendPassengerWelcomeEmail({ to, fullName }) {
  return sendAppEmail({
    to,
    subject: 'Welcome to SmartMove Rwanda',
    title: 'Welcome to SmartMove Rwanda',
    intro: `Hello ${fullName || 'there'}, your passenger account is ready.`,
    lines: [
      'You can now search trips, compare operators, and manage your travel from one dashboard.',
      'Use your registered email or phone number to sign in securely.',
    ],
    ctaLabel: 'Open SmartMove',
    ctaUrl: `${String(env.FRONTEND_URL || '').replace(/\/+$/, '')}/login`,
    footer: 'Need help? Reply to this email or contact SmartMove support.',
  });
}

export async function sendCompanyApplicationSubmittedEmail({ to, ownerName, companyName, registrationNumber }) {
  return sendAppEmail({
    to,
    subject: 'SmartMove company application received',
    title: 'Company application received',
    intro: `Hello ${ownerName || 'there'}, we received your transport company application.`,
    lines: [
      `Company: ${companyName}`,
      `Registration number: ${registrationNumber}`,
      'Status: Pending SmartMove administrator review.',
      'You will receive another email when your application is approved or rejected.',
    ],
    ctaLabel: 'View sign-in page',
    ctaUrl: `${String(env.FRONTEND_URL || '').replace(/\/+$/, '')}/login`,
  });
}

export async function sendCompanyApplicationDecisionEmail({ to, ownerName, companyName, approved, notes }) {
  return sendAppEmail({
    to,
    subject: approved ? 'Your SmartMove company application was approved' : 'Your SmartMove company application was reviewed',
    title: approved ? 'Company application approved' : 'Company application update',
    intro: approved
      ? `Hello ${ownerName || 'there'}, your company has been approved on SmartMove Rwanda.`
      : `Hello ${ownerName || 'there'}, your company application was not approved at this time.`,
    lines: [
      `Company: ${companyName}`,
      notes ? `Reviewer note: ${notes}` : null,
      approved
        ? 'You can now sign in to manage your company profile, fleet, routes, and staff.'
        : 'You can contact SmartMove support for clarification before submitting a new application.',
    ],
    ctaLabel: approved ? 'Sign in to dashboard' : 'Contact support',
    ctaUrl: `${String(env.FRONTEND_URL || '').replace(/\/+$/, '')}/${approved ? 'login' : 'contact'}`,
  });
}

export async function sendInvitationAcceptedEmail({ to, fullName, roleLabel, companyName }) {
  return sendAppEmail({
    to,
    subject: 'Your SmartMove account is active',
    title: 'Account activation successful',
    intro: `Hello ${fullName || 'there'}, your SmartMove account is now active.`,
    lines: [
      `Role: ${roleLabel || 'Staff'}`,
      companyName ? `Company: ${companyName}` : 'Workspace: SmartMove platform',
      `Activated: ${formatDateTime(new Date())}`,
    ],
    ctaLabel: 'Sign in',
    ctaUrl: `${String(env.FRONTEND_URL || '').replace(/\/+$/, '')}/login`,
  });
}

export default {
  getEmailConfigurationStatus,
  isEmailConfigured,
  verifyEmailTransport,
  sendAppEmail,
  sendStaffInvitationEmail,
  sendPassengerWelcomeEmail,
  sendCompanyApplicationSubmittedEmail,
  sendCompanyApplicationDecisionEmail,
  sendInvitationAcceptedEmail,
};
