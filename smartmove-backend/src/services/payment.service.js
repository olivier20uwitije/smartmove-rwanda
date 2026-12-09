import { prisma } from '../config/database.js';
import { AppError } from '../utils/response.js';
import { recordAudit } from './audit.service.js';
import { sendAppEmail } from './notification.service.js';
import { env } from '../config/env.js';
import {
  getProviderDefinition,
  getProviderForPaymentMethod,
  initiateProviderPayment,
  verifyWebhookSignature,
  isSandboxEnvironment,
  normalizeProviderKey,
} from './paymentProvider.service.js';
import {
  getEnabledPaymentMethodsForCompany,
  resolveCompanySetting,
} from './companyPaymentSettings.service.js';
import { verifyOtp } from './otp.service.js';

function n(v){ return v == null ? null : Number(v); }
function toId(v,label='id'){ const num=Number.parseInt(v,10); if(!Number.isFinite(num)||num<=0) throw new AppError(`Invalid ${label}`,400); return BigInt(num); }
function now(){ return new Date(); }
function money(v){ return Number(v||0); }

function makeTxRef(prefix='PAY') {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2,8).toUpperCase()}`;
}

const METHOD_MAP = Object.freeze({
  MOMO: 'MTN_MOMO',
  MTN_MOMO: 'MTN_MOMO',
  AIRTEL_MONEY: 'AIRTEL_MONEY',
  BANK_TRANSFER: 'BANK_TRANSFER',
  CARD: 'CARD',
  CASH: 'CASH',
});

function normalizeMethod(method) {
  const chosen = METHOD_MAP[String(method || 'MOMO').toUpperCase()];
  if (!chosen) throw new AppError('Unsupported payment method', 400);
  return chosen;
}

function parseGateway(value) {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function serializePayment(payment, { booking = null, extra = {} } = {}) {
  const definition = payment.provider ? getProviderDefinition(payment.provider) : null;
  return {
    id: n(payment.id),
    bookingId: n(payment.booking_id),
    bookingRef: booking?.booking_ref || null,
    amount: money(payment.amount),
    method: payment.method,
    provider: payment.provider || null,
    providerLabel: definition?.label || null,
    providerRef: payment.provider_ref || null,
    transactionRef: payment.transaction_ref,
    status: payment.status,
    paidAt: payment.paid_at,
    failureReason: payment.failure_reason || null,
    requiresOtp: Boolean(definition?.requiresOtp),
    createdAt: payment.created_at,
    updatedAt: payment.updated_at || payment.created_at,
    ...extra,
  };
}

async function getBookingForPayment(bookingId, auth, tx=prisma) {
  const booking = await tx.bookings.findUnique({
    where: { id: toId(bookingId,'booking id') },
    include: {
      users: { select: { id: true, full_name: true, email: true } },
      schedules: { include: { routes: { include: { companies: { select: { id: true, name: true } } } }, buses: { select: { plate_number: true, model: true } } } },
      booking_passengers: { include: { seats: { select: { seat_number: true, seat_type: true } } } },
      payments: { orderBy: { created_at: 'desc' } },
    },
  });
  if (!booking) throw new AppError('Booking not found', 404);
  const isOwner = String(booking.passenger_id) === String(auth.userId);
  const isPrivileged = ['SUPER_ADMIN','ADMIN','FINANCE_OFFICER','COMPANY_MANAGER','TRANSPORT_COMPANY_OWNER'].includes(auth.roleKey);
  const sameCompany = auth.companyId && String(booking.schedules.routes.company_id) === String(auth.companyId);
  if (!isOwner && !(isPrivileged && (['SUPER_ADMIN','ADMIN'].includes(auth.roleKey) || sameCompany))) {
    if (!isOwner) throw new AppError('You do not have access to this booking', 403);
  }
  return booking;
}

function assertBookingPayable(booking) {
  if (booking.status === 'CANCELLED' || booking.status === 'REFUNDED') throw new AppError('This booking cannot be paid', 409);
  if (booking.status === 'CONFIRMED') throw new AppError('This booking is already confirmed', 409);
  if (new Date(booking.schedules.departure_time) <= now()) throw new AppError('This trip has already departed', 409);
}

async function assertNoCompetingSuccess(tx, payment) {
  const other = await tx.payments.findFirst({
    where: {
      booking_id: payment.booking_id,
      status: 'SUCCESS',
      id: { not: payment.id },
    },
    select: { id: true, transaction_ref: true },
  });
  if (other) {
    throw new AppError('This booking already has a successful payment', 409);
  }
}

async function resolveProviderContext(booking, method) {
  const provider = getProviderForPaymentMethod(method);
  const definition = getProviderDefinition(provider);
  if (!definition) throw new AppError('Unsupported payment provider', 400);
  const companyId = booking.schedules?.routes?.company_id;

  if (provider === 'CASH') {
    return {
      provider,
      definition,
      companyId,
      setting: null,
      credentials: {},
      environment: 'MANUAL',
    };
  }

  const resolved = await resolveCompanySetting(companyId, provider, { includeDisabled: true });

  if (!resolved) {
    throw new AppError(`${definition.label} is not enabled for this company`, 409);
  }
  if (!resolved.setting.enabled) {
    throw new AppError(`${definition.label} is disabled for this company`, 409);
  }

  return {
    provider,
    definition,
    companyId,
    setting: resolved.setting,
    credentials: resolved.credentials,
    environment: resolved.setting.environment,
  };
}

function nextStepFor({ definition, mode, otpRequired }) {
  if (mode === 'CASH') {
    return 'Cash payment recorded as pending. A company agent must confirm receipt before the ticket is marked paid.';
  }
  if (mode === 'SANDBOX') {
    return otpRequired
      ? `Sandbox ${definition.label} payment created. Request a verification code to complete the payment.`
      : `Sandbox ${definition.label} payment created.`;
  }
  return 'Complete payment with the selected provider. The booking will be confirmed only after a verified provider confirmation/webhook.';
}

export async function initiatePayment({ auth, payload, req, idempotencyKey = null }) {
  const { bookingId, phone } = payload;
  const chosen = normalizeMethod(payload.method);
  const key = idempotencyKey ? String(idempotencyKey).trim().slice(0, 150) : null;

  const result = await prisma.$transaction(async (tx) => {
    const booking = await getBookingForPayment(bookingId, auth, tx);
    if (String(booking.passenger_id) !== String(auth.userId) && !['SUPER_ADMIN','ADMIN'].includes(auth.roleKey)) {
      throw new AppError('You can only pay for your own booking', 403);
    }

    if (key) {
      const existingByKey = await tx.payments.findUnique({ where: { idempotency_key: key } });
      if (existingByKey) {
        if (String(existingByKey.booking_id) !== String(booking.id)) {
          throw new AppError('This idempotency key belongs to a different booking', 409);
        }
        if (existingByKey.status === 'PENDING' || existingByKey.status === 'SUCCESS') {
          return { booking, payment: existingByKey, reused: true };
        }
        await tx.payments.update({
          where: { id: existingByKey.id },
          data: { idempotency_key: null },
        });
      }
    }

    assertBookingPayable(booking);

    const existingPending = booking.payments.find(
      (p) => p.status === 'PENDING' && p.method === chosen && p.provider,
    );
    if (existingPending) {
      return { booking, payment: existingPending, reused: true };
    }

    const provider = getProviderForPaymentMethod(chosen);
    const payment = await tx.payments.create({
      data: {
        booking_id: booking.id,
        amount: booking.total_amount,
        method: chosen,
        provider,
        transaction_ref: makeTxRef(chosen),
        status: 'PENDING',
        idempotency_key: key,
        initiated_by: auth.userId ? BigInt(auth.userId) : null,
        gateway_response: phone ? JSON.stringify({ phone, initiatedBy: auth.userId }) : null,
      },
    });

    return { booking, payment, reused: false };
  });

  if (result.reused) {
    const definition =
      getProviderDefinition(result.payment.provider) ||
      getProviderDefinition(getProviderForPaymentMethod(result.payment.method));
    const gateway = parseGateway(result.payment.gateway_response);
    const mode = gateway.mode || (result.payment.method === 'CASH' ? 'CASH' : 'SANDBOX');
    const otpRequired = gateway.otpRequired ?? Boolean(definition?.requiresOtp);
    const nextStep =
      result.payment.status === 'SUCCESS'
        ? 'Payment already confirmed. Your ticket is ready.'
        : nextStepFor({ definition, mode, otpRequired });

    return {
      payment: serializePayment(result.payment, {
        booking: result.booking,
        extra: {
          mode,
          environment: gateway.environment || null,
          sandbox: env.PAYMENT_SANDBOX_MODE,
          otpRequired,
        },
      }),
      reused: true,
      nextStep,
    };
  }

  let context;
  try {
    context = await resolveProviderContext(result.booking, result.payment.method);
    const initiation = initiateProviderPayment({
      provider: context.provider,
      environment: context.environment,
      credentials: context.credentials,
      payment: result.payment,
      phone,
    });

    const merged = {
      ...parseGateway(result.payment.gateway_response),
      provider: context.provider,
      mode: initiation.mode,
      providerRef: initiation.providerRef || null,
      otpRequired: Boolean(initiation.otpRequired),
      environment: context.environment,
    };

    const updated = await prisma.payments.update({
      where: { id: result.payment.id },
      data: {
        provider_ref: initiation.providerRef || null,
        gateway_response: JSON.stringify(merged),
        updated_at: now(),
      },
    });

    result.payment = updated;
    result.initiation = initiation;
  } catch (error) {
    await prisma.payments.update({
      where: { id: result.payment.id },
      data: {
        status: 'FAILED',
        failure_reason: String(error.message || 'Provider initiation failed').slice(0, 255),
        gateway_response: JSON.stringify({
          ...parseGateway(result.payment.gateway_response),
          provider: context?.provider || result.payment.provider || null,
          mode: 'INITIATION_FAILED',
          reason: String(error.message || '').slice(0, 255),
          environment: context?.environment || null,
        }),
        updated_at: now(),
      },
    });

    await recordAudit({
      userId: auth.userId,
      action: 'PAYMENT_INITIATION_FAILED',
      entityType: 'payment',
      entityId: result.payment.id,
      details: {
        bookingId: n(result.booking.id),
        method: result.payment.method,
        provider: context?.provider || result.payment.provider || null,
        reason: String(error.message || '').slice(0, 200),
      },
      req,
    });

    throw error;
  }

  const definition = context.definition;
  const gateway = parseGateway(result.payment.gateway_response);
  const mode = gateway.mode || (result.payment.method === 'CASH' ? 'CASH' : 'SANDBOX');
  const otpRequired = gateway.otpRequired ?? Boolean(definition.requiresOtp);

  await recordAudit({
    userId: auth.userId,
    action: 'PAYMENT_INITIATED',
    entityType: 'payment',
    entityId: result.payment.id,
    details: {
      bookingId: n(result.booking.id),
      method: result.payment.method,
      provider: context.provider,
      mode,
      transactionRef: result.payment.transaction_ref,
    },
    req,
  });

  return {
    payment: serializePayment(result.payment, {
      booking: result.booking,
      extra: {
        mode,
        environment: context.environment,
        sandbox: !isSandboxEnvironment(context.environment) ? false : env.PAYMENT_SANDBOX_MODE,
        otpRequired,
      },
    }),
    reused: false,
    nextStep: nextStepFor({ definition, mode, otpRequired }),
  };
}

async function markBookingConfirmed(tx, booking, actorUserId, source, req) {
  const fresh = await tx.bookings.findUnique({ where: { id: booking.id }, select: { status: true, booking_ref: true, passenger_id: true } });
  if (!fresh) throw new AppError('Booking not found', 404);
  if (fresh.status === 'CONFIRMED') return { alreadyConfirmed: true };
  if (['CANCELLED','REFUNDED'].includes(fresh.status)) throw new AppError('Booking cannot be confirmed in its current state', 409);

  await tx.bookings.update({ where: { id: booking.id }, data: { status: 'CONFIRMED', updated_at: now() } });
  await tx.booking_status_history.create({ data: { booking_id: booking.id, old_status: fresh.status, new_status: 'CONFIRMED', changed_by: actorUserId ? BigInt(actorUserId) : null, note: `Payment confirmed via ${source}` } });
  await tx.booking_passengers.updateMany({ where: { booking_id: booking.id, ticket_status: 'CANCELLED' }, data: { ticket_status: 'VALID' } });

  return { alreadyConfirmed: false };
}

async function recordFailedWebhook(payload, details) {
  try {
    const provider = normalizeProviderKey(payload.provider || 'UNKNOWN').slice(0, 40) || 'UNKNOWN';
    const eventId = String(payload.providerEventId || `rejected-${Date.now()}`).slice(0, 150);
    await prisma.payment_webhook_events.create({
      data: {
        provider,
        provider_event_id: eventId,
        payload: JSON.stringify({ payload, details }).slice(0, 60000),
        processing_status: 'FAILED',
        processed_at: now(),
        signature_valid: Boolean(details.signatureValid),
        event_type: payload.status || null,
        processing_error: String(details.reason || 'Webhook rejected').slice(0, 255),
      },
    });
  } catch {
    // ignore logging failure
  }
}

export async function confirmPaymentWebhook({ payload, req, sharedSecretValid = false, rawBody = null }) {
  const { provider, providerEventId, transactionRef, status, paidAt, amount, raw } = payload;

  const payment = await prisma.payments.findUnique({
    where: { transaction_ref: transactionRef },
    include: {
      bookings: {
        include: {
          users: { select: { id:true, full_name:true, email:true } },
          schedules: { include: { routes: { include: { companies: { select: { id: true, name: true } } } }, buses: { select: { plate_number: true } } } },
          booking_passengers: { include: { seats: { select: { seat_number: true } } } },
        },
      },
    },
  });

  if (!payment) {
    await recordFailedWebhook(payload, { reason: 'Payment transaction not found', signatureValid: false });
    throw new AppError('Payment transaction not found for webhook', 404);
  }

  const providerKey = normalizeProviderKey(provider || payment.provider || '');
  if (payment.provider && providerKey && providerKey !== normalizeProviderKey(payment.provider)) {
    await recordFailedWebhook(payload, { reason: 'Provider does not match payment', signatureValid: false });
    throw new AppError('Webhook provider does not match the payment provider', 409);
  }

  const companyId = payment.bookings?.schedules?.routes?.company_id;
  const resolved = payment.provider
    ? await resolveCompanySetting(companyId, payment.provider, { includeDisabled: true })
    : null;
  let signatureValid = false;

  if (resolved?.credentials?.webhookSecret) {
    const verification = verifyWebhookSignature({
      provider: payment.provider,
      credentials: resolved.credentials,
      headers: req?.headers || {},
      rawBody: rawBody ?? JSON.stringify(payload),
    });
    signatureValid = verification.valid;
    if (!verification.valid) {
      await recordFailedWebhook(payload, {
        reason: verification.reason,
        signatureValid: false,
        paymentId: n(payment.id),
      });
      throw new AppError('Invalid webhook signature', 401);
    }
  } else if (env.PAYMENT_WEBHOOK_SECRET) {
    signatureValid = Boolean(sharedSecretValid);
    if (!signatureValid) {
      await recordFailedWebhook(payload, {
        reason: 'Invalid shared webhook secret',
        signatureValid: false,
        paymentId: n(payment.id),
      });
      throw new AppError('Invalid webhook signature', 401);
    }
  } else {
    await recordFailedWebhook(payload, {
      reason: 'No webhook verification secret is configured',
      signatureValid: false,
      paymentId: n(payment.id),
    });
    throw new AppError('Webhook verification is not configured for this provider', 503);
  }

  if (amount != null && Number(amount) !== Number(payment.amount)) {
    await recordFailedWebhook(payload, {
      reason: 'Webhook amount does not match payment amount',
      signatureValid,
      paymentId: n(payment.id),
    });
    throw new AppError('Webhook amount does not match payment amount', 409);
  }

  const event = await prisma.$transaction(async (tx) => {
    const existing = await tx.payment_webhook_events.findUnique({
      where: { provider_provider_event_id: { provider: providerKey, provider_event_id: providerEventId } },
    }).catch(() => null);
    const existing2 = existing || await tx.payment_webhook_events.findFirst({ where: { provider: providerKey, provider_event_id: providerEventId } });
    if (existing2) return { duplicate: true, payment: null, paymentId: n(payment.id), status: payment.status };

    await tx.payment_webhook_events.create({
      data: {
        provider: providerKey,
        provider_event_id: providerEventId,
        payload: JSON.stringify(raw || payload),
        processing_status: 'RECEIVED',
        company_payment_setting_id: resolved?.setting?.id || null,
        payment_id: payment.id,
        signature_valid: signatureValid,
        event_type: status,
      },
    });

    if (status === 'PENDING') {
      await tx.payments.update({
        where: { id: payment.id },
        data: {
          gateway_response: JSON.stringify({ ...parseGateway(payment.gateway_response), provider: providerKey, providerEventId, status, raw: raw || null }),
          updated_at: now(),
        },
      });
      await tx.payment_webhook_events.updateMany({ where: { provider: providerKey, provider_event_id: providerEventId }, data: { processing_status: 'PROCESSED', processed_at: now() } });
      return { duplicate: false, paymentId: n(payment.id), bookingId: n(payment.booking_id), status: 'PENDING' };
    }

    if (status === 'SUCCESS') {
      if (payment.status === 'SUCCESS') {
        await tx.payment_webhook_events.updateMany({ where: { provider: providerKey, provider_event_id: providerEventId }, data: { processing_status: 'PROCESSED', processed_at: now() } });
        return { duplicate: false, paymentId: n(payment.id), bookingId: n(payment.booking_id), status: 'SUCCESS', alreadyFinal: true };
      }

      await assertNoCompetingSuccess(tx, payment);

      const updated = await tx.payments.update({
        where: { id: payment.id },
        data: {
          status: 'SUCCESS',
          paid_at: paidAt ? new Date(paidAt) : now(),
          failure_reason: null,
          gateway_response: JSON.stringify({ ...parseGateway(payment.gateway_response), provider: providerKey, providerEventId, status, raw: raw || null }),
          updated_at: now(),
        },
      });

      await markBookingConfirmed(tx, payment.bookings, payment.bookings.passenger_id, `${providerKey} webhook`, req);
      await tx.payment_webhook_events.updateMany({ where: { provider: providerKey, provider_event_id: providerEventId }, data: { processing_status: 'PROCESSED', processed_at: now() } });

      await recordAudit({
        userId: null,
        action: 'PAYMENT_WEBHOOK_CONFIRMED',
        entityType: 'payment',
        entityId: updated.id,
        details: { provider: providerKey, providerEventId, status, signatureValid, transactionRef },
        req,
        client: tx,
      });

      return { duplicate: false, paymentId: n(payment.id), bookingId: n(payment.booking_id), status: 'SUCCESS' };
    }

    if (payment.status === 'SUCCESS') {
      await tx.payment_webhook_events.updateMany({ where: { provider: providerKey, provider_event_id: providerEventId }, data: { processing_status: 'PROCESSED', processed_at: now() } });
      return { duplicate: false, paymentId: n(payment.id), bookingId: n(payment.booking_id), status: 'SUCCESS', ignoredLateProviderStatus: status };
    }

    const updated = await tx.payments.update({
      where: { id: payment.id },
      data: {
        status: 'FAILED',
        failure_reason: `Provider status: ${status}`.slice(0, 255),
        gateway_response: JSON.stringify({ ...parseGateway(payment.gateway_response), provider: providerKey, providerEventId, status, raw: raw || null }),
        updated_at: now(),
      },
    });

    await tx.payment_webhook_events.updateMany({ where: { provider: providerKey, provider_event_id: providerEventId }, data: { processing_status: 'PROCESSED', processed_at: now() } });

    await recordAudit({
      userId: null,
      action: 'PAYMENT_WEBHOOK_FAILED',
      entityType: 'payment',
      entityId: updated.id,
      details: { provider: providerKey, providerEventId, status, signatureValid, transactionRef },
      req,
      client: tx,
    });

    return { duplicate: false, paymentId: n(payment.id), bookingId: n(payment.booking_id), status: 'FAILED', providerStatus: status };
  });

  return event;
}

export async function confirmSandboxPaymentWithOtp({ auth, paymentId, code, req }) {
  await verifyOtp({ auth, purpose: 'PAYMENT_CONFIRMATION', code, paymentId, req });

  const id = toId(paymentId, 'payment id');
  const out = await prisma.$transaction(async (tx) => {
    const payment = await tx.payments.findUnique({
      where: { id },
      include: {
        bookings: {
          include: {
            users: { select: { id: true, full_name: true, email: true } },
            schedules: { include: { routes: { include: { companies: { select: { id: true, name: true } } } }, buses: { select: { plate_number: true } } } },
            booking_passengers: { include: { seats: { select: { seat_number: true } } } },
          },
        },
      },
    });

    if (!payment) throw new AppError('Payment not found', 404);
    if (String(payment.bookings.passenger_id) !== String(auth.userId) && !['SUPER_ADMIN','ADMIN'].includes(auth.roleKey)) {
      throw new AppError('You do not have access to this payment', 403);
    }
    if (payment.status === 'SUCCESS') return { already: true, paymentId: n(payment.id), bookingId: n(payment.booking_id), status: 'SUCCESS' };
    if (payment.status !== 'PENDING') throw new AppError('This payment cannot be confirmed', 409);

    const companyId = payment.bookings?.schedules?.routes?.company_id;
    const resolved = payment.provider ? await resolveCompanySetting(companyId, payment.provider) : null;
    if (!env.PAYMENT_SANDBOX_MODE || resolved?.setting?.environment === 'PRODUCTION') {
      throw new AppError('Sandbox confirmation is not available for live provider payments', 409);
    }

    await assertNoCompetingSuccess(tx, payment);

    const updated = await tx.payments.update({
      where: { id },
      data: {
        status: 'SUCCESS',
        paid_at: now(),
        failure_reason: null,
        gateway_response: JSON.stringify({
          ...parseGateway(payment.gateway_response),
          type: 'SANDBOX_OTP_CONFIRMATION',
          confirmedBy: auth.userId,
          otpVerified: true,
        }),
        updated_at: now(),
      },
    });

    await markBookingConfirmed(tx, payment.bookings, auth.userId, 'sandbox OTP confirmation', req);

    await recordAudit({
      userId: auth.userId,
      action: 'PAYMENT_SANDBOX_CONFIRMED',
      entityType: 'payment',
      entityId: updated.id,
      details: { provider: payment.provider, transactionRef: payment.transaction_ref },
      req,
      client: tx,
    });

    return { already: false, paymentId: n(payment.id), bookingId: n(payment.booking_id), status: 'SUCCESS' };
  });

  return out;
}

export async function getPaymentStatus({ auth, paymentId }) {
  const payment = await prisma.payments.findUnique({
    where: { id: toId(paymentId, 'payment id') },
    include: {
      bookings: {
        include: {
          schedules: { include: { routes: { select: { company_id: true, origin_city: true, destination_city: true } } } },
        },
      },
    },
  });
  if (!payment) throw new AppError('Payment not found', 404);

  const isOwner = String(payment.bookings.passenger_id) === String(auth.userId);
  const isGlobal = ['SUPER_ADMIN','ADMIN'].includes(auth.roleKey);
  const isCompanyStaff = ['FINANCE_OFFICER','COMPANY_MANAGER','TRANSPORT_COMPANY_OWNER','BOOKING_AGENT'].includes(auth.roleKey)
    && auth.companyId
    && String(payment.bookings.schedules.routes.company_id) === String(auth.companyId);
  if (!isOwner && !isGlobal && !isCompanyStaff) {
    throw new AppError('You do not have access to this payment', 403);
  }

  const definition = payment.provider ? getProviderDefinition(payment.provider) : null;

  return serializePayment(payment, {
    booking: payment.bookings,
    extra: {
      bookingStatus: payment.bookings.status,
      route: `${payment.bookings.schedules.routes.origin_city} to ${payment.bookings.schedules.routes.destination_city}`,
      sandbox: env.PAYMENT_SANDBOX_MODE,
      nextStep:
        payment.status === 'SUCCESS'
          ? 'Payment confirmed. Your ticket is ready.'
          : payment.method === 'CASH'
            ? 'Cash payment awaiting agent confirmation.'
            : payment.status === 'PENDING' && definition?.requiresOtp
              ? 'Request a verification code to confirm this sandbox payment.'
              : 'Awaiting provider confirmation.',
    },
  });
}

export async function getBookingPaymentMethods({ auth, bookingId }) {
  const booking = await getBookingForPayment(bookingId, auth);
  const companyId = booking.schedules?.routes?.company_id;
  const methods = await getEnabledPaymentMethodsForCompany(companyId);

  return {
    bookingId: n(booking.id),
    bookingRef: booking.booking_ref,
    companyId: n(companyId),
    company: booking.schedules?.routes?.companies?.name || null,
    sandboxMode: env.PAYMENT_SANDBOX_MODE,
    methods,
  };
}

export async function confirmCashPayment({ auth, paymentId, note, req }) {
  if (!['SUPER_ADMIN','ADMIN','FINANCE_OFFICER','COMPANY_MANAGER','TRANSPORT_COMPANY_OWNER','BOOKING_AGENT'].includes(auth.roleKey)) {
    throw new AppError('You do not have permission to confirm cash payments', 403);
  }
  const id = toId(paymentId, 'payment id');
  const out = await prisma.$transaction(async (tx) => {
    const payment = await tx.payments.findUnique({ where: { id }, include: { bookings: { include: { schedules: { include: { routes: true } } } } } });
    if (!payment) throw new AppError('Payment not found', 404);
    if (payment.method !== 'CASH') throw new AppError('Only cash payments can be manually confirmed', 400);
    const companyId = n(payment.bookings.schedules.routes.company_id);
    if (auth.companyId && String(auth.companyId) !== String(companyId) && !['SUPER_ADMIN','ADMIN'].includes(auth.roleKey)) {
      throw new AppError('You cannot confirm payments for another company', 403);
    }
    if (payment.status === 'SUCCESS') return { already: true, bookingId: n(payment.booking_id) };

    await assertNoCompetingSuccess(tx, payment);

    await tx.payments.update({ where: { id }, data: { status: 'SUCCESS', paid_at: now(), failure_reason: null, gateway_response: JSON.stringify({ confirmedBy: auth.userId, note: note || null, type: 'CASH_CONFIRMATION' }), updated_at: now() } });
    await markBookingConfirmed(tx, payment.bookings, auth.userId, 'cash confirmation', req);

    await recordAudit({
      userId: auth.userId,
      action: 'PAYMENT_CASH_CONFIRMED',
      entityType: 'payment',
      entityId: id,
      details: { note: note || null },
      req,
      client: tx,
    });

    return { already: false, bookingId: n(payment.booking_id) };
  });
  return out;
}

export async function sendBookingConfirmedEmail(bookingId) {
  const booking = await prisma.bookings.findUnique({
    where: { id: toId(bookingId,'booking id') },
    include: {
      users: { select: { full_name: true, email: true } },
      schedules: { include: { routes: { include: { companies: { select: { name: true } } } }, buses: { select: { plate_number: true } } } },
      booking_passengers: { include: { seats: { select: { seat_number: true } } } },
      payments: { orderBy: { created_at: 'desc' }, take: 1 },
    },
  });
  if (!booking || !booking.users?.email) return { sent: false, reason: 'MISSING_RECIPIENT' };
  const s = booking.schedules;
  const ticketLines = booking.booking_passengers.map((t) => `${t.ticket_number} - ${t.passenger_name} (Seat ${t.seats.seat_number})`);
  const frontend = String(env.FRONTEND_URL || '').replace(/\/+$/, '');
  const ticketLink = `${frontend}/dashboard/passenger/tickets`;
  const r = await sendAppEmail({
    to: booking.users.email,
    subject: `SmartMove booking confirmed: ${booking.booking_ref}`,
    title: 'Booking confirmed',
    intro: `Hello ${booking.users.full_name || 'there'}, your booking is confirmed and your digital ticket is ready.`,
    lines: [
      `Booking reference: ${booking.booking_ref}`,
      `Route: ${s.routes.origin_city} to ${s.routes.destination_city}`,
      `Departure: ${new Date(s.departure_time).toLocaleString('en-RW', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Kigali' })}`,
      `Bus: ${s.buses.plate_number}`,
      `Company: ${s.routes.companies?.name || 'SmartMove operator'}`,
      `Payment: ${(booking.payments[0]?.status || 'PENDING')} (${booking.payments[0]?.method || 'N/A'})`,
      `Tickets: ${ticketLines.join(' | ')}`,
    ],
    ctaLabel: 'Open My Tickets',
    ctaUrl: ticketLink,
    footer: 'Show your QR code to authorized staff before boarding. Keep this email for reference.',
  });
  return r;
}
