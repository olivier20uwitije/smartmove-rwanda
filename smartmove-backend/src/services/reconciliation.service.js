import { prisma } from '../config/database.js';
import { AppError } from '../utils/response.js';
import { recordAudit } from './audit.service.js';

const STALE_PENDING_MINUTES = 30;
const SEVERITY_RANK = { CRITICAL: 3, HIGH: 2, MEDIUM: 1, LOW: 0 };

function number(value) {
  if (value === null || value === undefined) return 0;
  return Number(value);
}

function round(value, digits = 0) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function moneyEqual(left, right) {
  return Math.abs(number(left) - number(right)) < 0.01;
}

function scopedCompanyId(auth, requestedCompanyId) {
  if (['SUPER_ADMIN', 'ADMIN'].includes(auth.roleKey)) {
    const parsed = Number.parseInt(requestedCompanyId, 10);
    return Number.isFinite(parsed) && parsed > 0 ? BigInt(parsed) : null;
  }

  if (!auth.companyId) {
    throw new AppError('A company context is required for payment reconciliation', 403);
  }

  return BigInt(auth.companyId);
}

function routeLabel(payment) {
  const route = payment.bookings?.schedules?.routes;
  if (!route) return 'Unknown route';
  return `${route.origin_city} to ${route.destination_city}`;
}

function companyName(payment) {
  return payment.bookings?.schedules?.routes?.companies?.name || 'Unknown company';
}

function addException(list, payment, exception) {
  list.push({
    id: `payment-${payment.id}-${exception.type}`,
    paymentId: number(payment.id),
    transactionRef: payment.transaction_ref,
    bookingRef: payment.bookings.booking_ref,
    bookingId: number(payment.bookings.id),
    route: routeLabel(payment),
    company: companyName(payment),
    paymentStatus: payment.status,
    bookingStatus: payment.bookings.status,
    paymentMethod: payment.method,
    amount: number(payment.amount),
    expectedAmount: number(payment.bookings.total_amount),
    createdAt: payment.created_at,
    ...exception,
  });
}

function buildPaymentExceptions(payments) {
  const exceptions = [];
  const successCounts = new Map();

  for (const payment of payments) {
    if (payment.status === 'SUCCESS') {
      const key = String(payment.booking_id);
      successCounts.set(key, (successCounts.get(key) || 0) + 1);
    }
  }

  for (const payment of payments) {
    const booking = payment.bookings;
    const amount = number(payment.amount);
    const expected = number(booking.total_amount);
    const duplicateCount = successCounts.get(String(payment.booking_id)) || 0;
    const ageMinutes = Math.max(
      0,
      Math.round((Date.now() - new Date(payment.created_at).getTime()) / 60000),
    );

    if (payment.status === 'SUCCESS') {
      if (!['CONFIRMED', 'COMPLETED'].includes(booking.status)) {
        addException(exceptions, payment, {
          type: 'PAID_BOOKING_INACTIVE',
          severity: 'HIGH',
          title: 'Successful payment linked to an inactive booking',
          detail: `Payment ${payment.transaction_ref} succeeded but booking ${booking.booking_ref} is ${booking.status}.`,
          suggestedAction: 'Review the booking status or process a refund if the trip was cancelled.',
          amountImpact: amount,
        });
      }

      if (!moneyEqual(amount, expected)) {
        addException(exceptions, payment, {
          type: 'AMOUNT_MISMATCH',
          severity: 'HIGH',
          title: 'Payment amount does not match booking total',
          detail: `Payment is ${amount.toFixed(2)} but the booking total is ${expected.toFixed(2)}.`,
          suggestedAction: 'Check the gateway record and correct the booking or refund the difference.',
          amountImpact: Math.abs(amount - expected),
          delta: round(amount - expected, 2),
        });
      }

      if (booking.status === 'PENDING' && moneyEqual(amount, expected)) {
        addException(exceptions, payment, {
          type: 'PAID_BOOKING_PENDING',
          severity: 'MEDIUM',
          title: 'Payment captured while booking is still pending',
          detail: `Payment ${payment.transaction_ref} succeeded but booking ${booking.booking_ref} has not been confirmed.`,
          suggestedAction: 'Confirm the booking if seats are still available, or refund the passenger.',
          amountImpact: 0,
        });
      }

      if (duplicateCount > 1) {
        addException(exceptions, payment, {
          type: 'DUPLICATE_SUCCESS',
          severity: 'MEDIUM',
          title: 'Multiple successful payments for the same booking',
          detail: `${duplicateCount} successful payments are linked to booking ${booking.booking_ref}.`,
          suggestedAction: 'Verify the gateway settlements and refund duplicate charges.',
          amountImpact: amount,
        });
      }
    }

    if (payment.status === 'PENDING' && ageMinutes > STALE_PENDING_MINUTES) {
      addException(exceptions, payment, {
        type: 'STALE_PENDING',
        severity: 'MEDIUM',
        title: 'Pending payment has exceeded the settlement window',
        detail: `Payment ${payment.transaction_ref} has been pending for ${ageMinutes} minutes.`,
        suggestedAction: 'Confirm the gateway status and expire the payment if it will not settle.',
        amountImpact: 0,
        ageMinutes,
      });
    }

    if (payment.status === 'FAILED') {
      addException(exceptions, payment, {
        type: 'FAILED_PAYMENT',
        severity: 'LOW',
        title: 'Failed gateway payment',
        detail: `Payment ${payment.transaction_ref} failed for booking ${booking.booking_ref}.`,
        suggestedAction: 'Notify the passenger and invite them to retry with another method.',
        amountImpact: 0,
      });
    }

    if (payment.status === 'REFUNDED' && booking.status !== 'REFUNDED') {
      addException(exceptions, payment, {
        type: 'REFUND_STATE_MISMATCH',
        severity: 'MEDIUM',
        title: 'Payment refunded but booking status is not refunded',
        detail: `Payment ${payment.transaction_ref} is refunded while booking ${booking.booking_ref} is ${booking.status}.`,
        suggestedAction: 'Align the booking status with the refund record and notify the passenger.',
        amountImpact: amount,
      });
    }
  }

  return exceptions;
}

function buildMissingPaymentExceptions(bookings) {
  return bookings.map((booking) => ({
    id: `booking-${booking.id}-MISSING_PAYMENT`,
    type: 'MISSING_PAYMENT',
    severity: 'HIGH',
    title: 'Confirmed booking has no successful payment',
    detail: `Booking ${booking.booking_ref} is confirmed but no successful payment was found.`,
    suggestedAction: 'Collect payment or cancel the booking before departure.',
    paymentId: null,
    transactionRef: null,
    bookingRef: booking.booking_ref,
    bookingId: number(booking.id),
    route: booking.schedules?.routes
      ? `${booking.schedules.routes.origin_city} to ${booking.schedules.routes.destination_city}`
      : 'Unknown route',
    company: booking.schedules?.routes?.companies?.name || 'Unknown company',
    paymentStatus: 'MISSING',
    bookingStatus: booking.status,
    paymentMethod: null,
    amount: 0,
    expectedAmount: number(booking.total_amount),
    amountImpact: number(booking.total_amount),
    createdAt: booking.created_at,
  }));
}

function filterExceptions(exceptions, query) {
  const severity = String(query.severity || '').trim().toUpperCase();
  const type = String(query.type || '').trim().toUpperCase();
  const search = String(query.search || '').trim().toLowerCase();

  return exceptions.filter((exception) => {
    if (severity && exception.severity !== severity) return false;
    if (type && exception.type !== type) return false;
    if (search) {
      const haystack = [
        exception.transactionRef,
        exception.bookingRef,
        exception.route,
        exception.company,
        exception.title,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });
}

function summarise(payments, exceptions, webhooks, reconciledCount) {
  const successful = payments.filter((payment) => payment.status === 'SUCCESS');
  const pending = payments.filter((payment) => payment.status === 'PENDING');
  const failed = payments.filter((payment) => payment.status === 'FAILED');
  const refunded = payments.filter((payment) => payment.status === 'REFUNDED');

  const byMethod = new Map();
  const byCompany = new Map();

  for (const payment of successful) {
    const method = byMethod.get(payment.method) || { method: payment.method, count: 0, amount: 0 };
    method.count += 1;
    method.amount += number(payment.amount);
    byMethod.set(payment.method, method);

    const company = companyName(payment);
    const companyEntry = byCompany.get(company) || { company, count: 0, amount: 0 };
    companyEntry.count += 1;
    companyEntry.amount += number(payment.amount);
    byCompany.set(company, companyEntry);
  }

  const webhookSummary = {
    total: webhooks.length,
    received: webhooks.filter((event) => event.processing_status === 'RECEIVED').length,
    processed: webhooks.filter((event) => event.processing_status === 'PROCESSED').length,
    failed: webhooks.filter((event) => event.processing_status === 'FAILED').length,
  };

  return {
    totalPayments: payments.length,
    successfulCount: successful.length,
    successfulAmount: round(successful.reduce((sum, payment) => sum + number(payment.amount), 0)),
    pendingCount: pending.length,
    pendingAmount: round(pending.reduce((sum, payment) => sum + number(payment.amount), 0)),
    failedCount: failed.length,
    refundedCount: refunded.length,
    refundedAmount: round(refunded.reduce((sum, payment) => sum + number(payment.amount), 0)),
    reconciledCount,
    matchRate: successful.length > 0 ? round((reconciledCount / successful.length) * 100) : 100,
    exceptionCount: exceptions.length,
    highSeverity: exceptions.filter((exception) => exception.severity === 'HIGH').length,
    mediumSeverity: exceptions.filter((exception) => exception.severity === 'MEDIUM').length,
    lowSeverity: exceptions.filter((exception) => exception.severity === 'LOW').length,
    unmatchedAmount: round(
      exceptions.reduce((sum, exception) => sum + number(exception.amountImpact), 0),
    ),
    byMethod: [...byMethod.values()].sort((a, b) => b.amount - a.amount),
    byCompany: [...byCompany.values()].sort((a, b) => b.amount - a.amount).slice(0, 8),
    webhooks: webhookSummary,
  };
}

export async function getReconciliation(auth, query = {}) {
  const companyId = scopedCompanyId(auth, query.companyId);
  const globalView = ['SUPER_ADMIN', 'ADMIN'].includes(auth.roleKey) && !companyId;

  const paymentWhere = {};
  if (companyId) {
    paymentWhere.bookings = { schedules: { routes: { company_id: companyId } } };
  }

  const bookingWhere = {
    status: 'CONFIRMED',
    payments: { none: { status: 'SUCCESS' } },
    ...(companyId ? { schedules: { routes: { company_id: companyId } } } : {}),
  };

  const [payments, confirmedWithoutPayment, webhooks] = await Promise.all([
    prisma.payments.findMany({
      where: paymentWhere,
      orderBy: { created_at: 'desc' },
      take: 3000,
      include: {
        refunds: { select: { amount: true, status: true } },
        bookings: {
          include: {
            users: { select: { full_name: true } },
            schedules: {
              include: {
                routes: {
                  include: { companies: { select: { name: true } } },
                },
              },
            },
          },
        },
      },
    }),
    prisma.bookings.findMany({
      where: bookingWhere,
      orderBy: { created_at: 'desc' },
      take: 1000,
      include: {
        users: { select: { full_name: true } },
        schedules: {
          include: {
            routes: {
              include: { companies: { select: { name: true } } },
            },
          },
        },
      },
    }),
    globalView
      ? prisma.payment_webhook_events.findMany({
          orderBy: { received_at: 'desc' },
          take: 500,
          select: {
            id: true,
            provider: true,
            provider_event_id: true,
            processing_status: true,
            received_at: true,
            processed_at: true,
          },
        })
      : [],
  ]);

  const successByBooking = new Map();
  for (const payment of payments) {
    if (payment.status === 'SUCCESS') {
      const key = String(payment.booking_id);
      successByBooking.set(key, (successByBooking.get(key) || 0) + 1);
    }
  }

  const reconciledCount = payments.filter((payment) => {
    if (payment.status !== 'SUCCESS') return false;
    if (!['CONFIRMED', 'COMPLETED'].includes(payment.bookings.status)) return false;
    if (!moneyEqual(payment.amount, payment.bookings.total_amount)) return false;
    return (successByBooking.get(String(payment.booking_id)) || 0) === 1;
  }).length;

  const exceptions = [
    ...buildPaymentExceptions(payments),
    ...buildMissingPaymentExceptions(confirmedWithoutPayment),
  ].sort(
    (a, b) =>
      SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] ||
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  const filtered = filterExceptions(exceptions, query);
  const summary = summarise(payments, exceptions, webhooks, reconciledCount);
  const types = [...new Set(exceptions.map((exception) => exception.type))].sort();

  return {
    generatedAt: new Date().toISOString(),
    scope: {
      role: auth.roleKey,
      companyId: companyId ? number(companyId) : null,
      companyName: auth.company?.name || null,
      globalView,
    },
    summary: {
      ...summary,
      returnedExceptions: filtered.length,
    },
    filters: { types, severities: ['HIGH', 'MEDIUM', 'LOW'] },
    byMethod: summary.byMethod,
    byCompany: summary.byCompany,
    exceptions: filtered.slice(0, 200),
    recentWebhooks: webhooks.slice(0, 10).map((event) => ({
      id: number(event.id),
      provider: event.provider,
      eventId: event.provider_event_id,
      status: event.processing_status,
      receivedAt: event.received_at,
      processedAt: event.processed_at,
    })),
  };
}

export async function runReconciliation(auth, query, req) {
  const data = await getReconciliation(auth, query);

  await recordAudit({
    userId: auth.userId,
    action: 'PAYMENT_RECONCILIATION_RUN',
    entityType: 'payments',
    entityId: null,
    details: {
      exceptionCount: data.summary.exceptionCount,
      matchRate: data.summary.matchRate,
      unmatchedAmount: data.summary.unmatchedAmount,
      companyId: data.scope.companyId,
    },
    req,
  });

  return { ...data, ranAt: new Date().toISOString() };
}

export default {
  getReconciliation,
  runReconciliation,
};

