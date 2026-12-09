import * as paymentService from '../services/payment.service.js';
import { sendSuccess } from '../utils/response.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/response.js';

export async function initiatePayment(req, res, next) {
  try {
    const body = req.validated.body;
    const idempotencyKey =
      req.get('idempotency-key') || body.idempotencyKey || null;
    const data = await paymentService.initiatePayment({
      auth: req.auth,
      payload: body,
      req,
      idempotencyKey,
    });
    return sendSuccess(res, { data, message: 'Payment initiated', statusCode: 201 });
  } catch (error) { return next(error); }
}

export async function confirmPaymentWebhook(req, res, next) {
  try {
    const configured = env.PAYMENT_WEBHOOK_SECRET;
    let sharedSecretValid = true;
    if (configured) {
      const provided = req.headers['x-smartmove-webhook-secret'] || req.headers['x-webhook-secret'];
      sharedSecretValid = Boolean(provided) && String(provided) === String(configured);
    }

    const data = await paymentService.confirmPaymentWebhook({
      payload: req.validated.body,
      req,
      sharedSecretValid,
      rawBody: req.rawBody,
    });

    if (data?.bookingId && data?.status === 'SUCCESS') {
      paymentService.sendBookingConfirmedEmail(data.bookingId).catch(() => {});
    }
    return sendSuccess(res, { data, message: 'Webhook processed' });
  } catch (error) { return next(error); }
}

export async function confirmCashPayment(req, res, next) {
  try {
    const data = await paymentService.confirmCashPayment({ auth: req.auth, paymentId: req.validated.body.paymentId, note: req.validated.body.note, req });
    if (data?.bookingId) {
      paymentService.sendBookingConfirmedEmail(data.bookingId).catch(() => {});
    }
    return sendSuccess(res, { data, message: 'Cash payment confirmed' });
  } catch (error) { return next(error); }
}

export async function confirmPaymentOtp(req, res, next) {
  try {
    const data = await paymentService.confirmSandboxPaymentWithOtp({
      auth: req.auth,
      paymentId: req.params.paymentId,
      code: req.validated.body.code,
      req,
    });
    if (data?.bookingId) {
      paymentService.sendBookingConfirmedEmail(data.bookingId).catch(() => {});
    }
    return sendSuccess(res, { data, message: 'Payment confirmed' });
  } catch (error) { return next(error); }
}

export async function status(req, res, next) {
  try {
    const data = await paymentService.getPaymentStatus({
      auth: req.auth,
      paymentId: req.params.paymentId,
    });
    return sendSuccess(res, { data, message: 'Payment status loaded' });
  } catch (error) { return next(error); }
}

export async function bookingMethods(req, res, next) {
  try {
    const data = await paymentService.getBookingPaymentMethods({
      auth: req.auth,
      bookingId: req.params.bookingId,
    });
    return sendSuccess(res, { data, message: 'Payment methods loaded' });
  } catch (error) { return next(error); }
}

export async function webhookHealth(req, res) {
  return sendSuccess(res, {
    message: 'Payment webhook endpoint is reachable',
    data: {
      signatureScheme: env.PAYMENT_WEBHOOK_SECRET ? 'SHARED_SECRET_OR_PROVIDER_HMAC' : 'PROVIDER_HMAC',
      sandboxMode: env.PAYMENT_SANDBOX_MODE,
    },
  });
}
