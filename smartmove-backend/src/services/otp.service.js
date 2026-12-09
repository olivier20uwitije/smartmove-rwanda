import crypto from 'node:crypto';
import { prisma } from '../config/database.js';
import { env, isProduction } from '../config/env.js';
import { AppError } from '../utils/response.js';
import { recordAudit, recordSecurityEvent } from './audit.service.js';
import { sendAppEmail } from './notification.service.js';
import { safeEqual } from '../utils/encryption.js';
import { getProviderDefinition } from './paymentProvider.service.js';
import { resolveCompanySetting } from './companyPaymentSettings.service.js';

export const OTP_PURPOSES = Object.freeze([
  'PAYMENT_CONFIRMATION',
  'EMAIL_VERIFICATION',
  'PHONE_VERIFICATION',
]);

const PURPOSE_LABELS = {
  PAYMENT_CONFIRMATION: 'payment confirmation',
  EMAIL_VERIFICATION: 'email verification',
  PHONE_VERIFICATION: 'phone verification',
};

function pepper() {
  return env.PAYMENT_OTP_HASH_PEPPER || env.JWT_SECRET;
}

function hashCode(purpose, userId, code) {
  return crypto
    .createHmac('sha256', pepper())
    .update(`${purpose}:${String(userId)}:${String(code)}`)
    .digest('hex');
}

function generateCode() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

function maskEmail(email) {
  const text = String(email || '');
  const [local, domain] = text.split('@');
  if (!domain) return '***';
  const shown = local.slice(0, Math.min(2, local.length));
  return `${shown}${'*'.repeat(Math.max(2, local.length - shown.length))}@${domain}`;
}

function maskPhone(phone) {
  const text = String(phone || '');
  if (text.length <= 4) return '***';
  return `${'*'.repeat(text.length - 4)}${text.slice(-4)}`;
}

function normalizePurpose(value) {
  const purpose = String(value || '').toUpperCase();
  if (!OTP_PURPOSES.includes(purpose)) throw new AppError('Unsupported OTP purpose', 400);
  return purpose;
}

async function loadPaymentContext(auth, paymentId) {
  const id = Number.parseInt(paymentId, 10);
  if (!Number.isFinite(id) || id <= 0) throw new AppError('Invalid payment id', 400);

  const payment = await prisma.payments.findUnique({
    where: { id: BigInt(id) },
    include: {
      bookings: {
        include: {
          schedules: { include: { routes: { select: { company_id: true } } } },
        },
      },
    },
  });
  if (!payment) throw new AppError('Payment not found', 404);

  const isOwner = String(payment.bookings?.passenger_id) === String(auth.userId);
  const isGlobal = ['SUPER_ADMIN', 'ADMIN'].includes(auth.roleKey);
  if (!isOwner && !isGlobal) {
    throw new AppError('You do not have access to this payment', 403);
  }

  if (payment.status === 'SUCCESS') throw new AppError('This payment is already confirmed', 409);
  if (payment.status !== 'PENDING') throw new AppError('This payment cannot be confirmed', 409);

  const provider = payment.provider || (payment.method === 'CASH' ? 'CASH' : null);
  const definition = getProviderDefinition(provider);
  if (!definition || definition.key === 'CASH' || definition.requiresOtp === false) {
    throw new AppError('This payment method does not require an OTP', 400);
  }

  const companyId = payment.bookings?.schedules?.routes?.company_id;
  const resolved = provider ? await resolveCompanySetting(companyId, provider) : null;
  if (!env.PAYMENT_SANDBOX_MODE && resolved?.setting?.environment === 'PRODUCTION') {
    throw new AppError(
      'Live provider payments are confirmed by the provider webhook. OTP confirmation is only available in sandbox mode.',
      409,
    );
  }

  return { payment, context: String(payment.id), provider: definition.key };
}

export async function requestOtp({ auth, purpose, paymentId, req = null }) {
  const normalizedPurpose = normalizePurpose(purpose);
  const user = await prisma.users.findUnique({
    where: { id: BigInt(auth.userId) },
    select: { id: true, email: true, phone: true, full_name: true },
  });
  if (!user) throw new AppError('Account not found', 404);

  let context = null;
  if (normalizedPurpose === 'PAYMENT_CONFIRMATION') {
    const loaded = await loadPaymentContext(auth, paymentId);
    context = loaded.context;
  }

  if (normalizedPurpose === 'PHONE_VERIFICATION') {
    throw new AppError(
      'SMS OTP delivery is not configured. Use email verification until an SMS provider is onboarded.',
      503,
    );
  }

  const windowStart = new Date(Date.now() - env.PAYMENT_OTP_WINDOW_MINUTES * 60 * 1000);
  const recentCount = await prisma.otp_verifications.count({
    where: {
      user_id: user.id,
      purpose: normalizedPurpose,
      created_at: { gte: windowStart },
    },
  });
  if (recentCount >= env.PAYMENT_OTP_MAX_PER_WINDOW) {
    await recordSecurityEvent({
      userId: auth.userId,
      eventType: 'OTP_RATE_LIMITED',
      severity: 'MEDIUM',
      details: { purpose: normalizedPurpose, ipAddress: req?.ip || null },
    });
    throw new AppError('Too many verification codes requested. Please wait before trying again.', 429);
  }

  const latest = await prisma.otp_verifications.findFirst({
    where: { user_id: user.id, purpose: normalizedPurpose, context },
    orderBy: { created_at: 'desc' },
    select: { created_at: true },
  });
  if (latest) {
    const elapsed = (Date.now() - new Date(latest.created_at).getTime()) / 1000;
    if (elapsed < env.PAYMENT_OTP_RESEND_SECONDS) {
      throw new AppError(
        `Please wait ${Math.ceil(env.PAYMENT_OTP_RESEND_SECONDS - elapsed)} seconds before requesting another code.`,
        429,
      );
    }
  }

  const code = generateCode();
  const codeHash = hashCode(normalizedPurpose, user.id, code);
  const expiresAt = new Date(Date.now() + env.PAYMENT_OTP_TTL_MINUTES * 60 * 1000);
  const destination = user.email;
  const channel = 'EMAIL';

  await prisma.$transaction(async (tx) => {
    await tx.otp_verifications.updateMany({
      where: {
        user_id: user.id,
        purpose: normalizedPurpose,
        context,
        verified_at: null,
        invalidated_at: null,
      },
      data: { invalidated_at: new Date() },
    });

    await tx.otp_verifications.create({
      data: {
        user_id: user.id,
        purpose: normalizedPurpose,
        code_hash: codeHash,
        expires_at: expiresAt,
        attempts: 0,
        max_attempts: env.PAYMENT_OTP_MAX_ATTEMPTS,
        delivery_channel: channel,
        destination,
        requested_ip: req?.ip ? String(req.ip).slice(0, 64) : null,
        context,
        sent_at: new Date(),
      },
    });
  });

  const label = PURPOSE_LABELS[normalizedPurpose];
  const delivery = await sendAppEmail({
    to: destination,
    subject: `SmartMove ${label} code`,
    title: `Your ${label} code`,
    intro: `Hello ${user.full_name || 'there'}, use the verification code below to continue.`,
    lines: [
      `Verification code: ${code}`,
      `This code expires in ${env.PAYMENT_OTP_TTL_MINUTES} minutes and can be used once.`,
      'Never share this code with anyone, including SmartMove staff.',
      'We will never ask for your mobile money or bank PIN.',
    ],
    footer: 'If you did not request this code, ignore this email and review your account activity.',
  });

  await recordAudit({
    userId: auth.userId,
    action: 'OTP_REQUESTED',
    entityType: normalizedPurpose === 'PAYMENT_CONFIRMATION' ? 'payment' : 'user',
    entityId: normalizedPurpose === 'PAYMENT_CONFIRMATION' ? BigInt(context) : user.id,
    details: {
      purpose: normalizedPurpose,
      channel,
      delivered: Boolean(delivery?.sent),
      deliveryReason: delivery?.sent ? null : delivery?.reason || null,
    },
    req,
  });

  const previewAllowed = !isProduction && env.PAYMENT_SANDBOX_MODE;

  return {
    purpose: normalizedPurpose,
    channel,
    destination: maskEmail(destination),
    expiresAt,
    resendAfterSeconds: env.PAYMENT_OTP_RESEND_SECONDS,
    maxAttempts: env.PAYMENT_OTP_MAX_ATTEMPTS,
    delivered: Boolean(delivery?.sent),
    deliveryReason: delivery?.sent ? null : delivery?.reason || 'DELIVERY_NOT_CONFIGURED',
    previewCode: previewAllowed ? code : undefined,
  };
}

export async function verifyOtp({ auth, purpose, code, paymentId, req = null }) {
  const normalizedPurpose = normalizePurpose(purpose);
  const input = String(code || '').trim();
  if (!/^\d{6}$/.test(input)) throw new AppError('Enter the 6-digit verification code', 400);

  let context = null;
  if (normalizedPurpose === 'PAYMENT_CONFIRMATION') {
    const loaded = await loadPaymentContext(auth, paymentId);
    context = loaded.context;
  }

  const record = await prisma.otp_verifications.findFirst({
    where: {
      user_id: BigInt(auth.userId),
      purpose: normalizedPurpose,
      context,
      verified_at: null,
      invalidated_at: null,
    },
    orderBy: { created_at: 'desc' },
  });

  if (!record) throw new AppError('No active verification code found. Request a new code.', 400);
  if (record.expires_at.getTime() <= Date.now()) {
    await prisma.otp_verifications.update({
      where: { id: record.id },
      data: { invalidated_at: new Date() },
    });
    throw new AppError('This verification code has expired. Request a new code.', 400);
  }
  if (record.attempts >= record.max_attempts) {
    await prisma.otp_verifications.update({
      where: { id: record.id },
      data: { invalidated_at: new Date() },
    });
    await recordSecurityEvent({
      userId: auth.userId,
      eventType: 'OTP_ATTEMPTS_EXCEEDED',
      severity: 'HIGH',
      details: { purpose: normalizedPurpose, ipAddress: req?.ip || null },
    });
    throw new AppError('Too many incorrect attempts. Request a new verification code.', 429);
  }

  const expected = hashCode(normalizedPurpose, record.user_id, input);
  const matches = safeEqual(expected, record.code_hash);

  if (!matches) {
    const attempts = record.attempts + 1;
    await prisma.otp_verifications.update({
      where: { id: record.id },
      data: {
        attempts,
        last_attempt_at: new Date(),
        ...(attempts >= record.max_attempts ? { invalidated_at: new Date() } : {}),
      },
    });

    await recordAudit({
      userId: auth.userId,
      action: 'OTP_VERIFICATION_FAILED',
      entityType: normalizedPurpose === 'PAYMENT_CONFIRMATION' ? 'payment' : 'user',
      entityId: normalizedPurpose === 'PAYMENT_CONFIRMATION' ? BigInt(context) : BigInt(auth.userId),
      details: { purpose: normalizedPurpose, attempts },
      req,
    });

    throw new AppError(
      `Incorrect verification code. ${Math.max(0, record.max_attempts - attempts)} attempt(s) remaining.`,
      400,
    );
  }

  await prisma.otp_verifications.update({
    where: { id: record.id },
    data: {
      verified_at: new Date(),
      attempts: record.attempts + 1,
      last_attempt_at: new Date(),
    },
  });

  if (normalizedPurpose === 'EMAIL_VERIFICATION') {
    await prisma.users.update({
      where: { id: BigInt(auth.userId) },
      data: { email_verified_at: new Date(), updated_at: new Date() },
    });
  }

  await recordAudit({
    userId: auth.userId,
    action: 'OTP_VERIFIED',
    entityType: normalizedPurpose === 'PAYMENT_CONFIRMATION' ? 'payment' : 'user',
    entityId: normalizedPurpose === 'PAYMENT_CONFIRMATION' ? BigInt(context) : BigInt(auth.userId),
    details: { purpose: normalizedPurpose },
    req,
  });

  return { verified: true, purpose: normalizedPurpose, paymentId: context ? Number(context) : null };
}

export default { OTP_PURPOSES, requestOtp, verifyOtp };
