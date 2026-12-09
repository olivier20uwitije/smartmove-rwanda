import { z } from 'zod';

export const initiatePaymentSchema = z.object({
  bookingId: z.coerce.number().int().positive(),
  method: z.enum(['MOMO', 'MTN_MOMO', 'AIRTEL_MONEY', 'BANK_TRANSFER', 'CARD', 'CASH']).optional(),
  phone: z.string().trim().min(7).max(30).optional().nullable(),
  idempotencyKey: z.string().trim().min(3).max(150).optional().nullable(),
});

export const verifyPaymentOtpSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code'),
});

export const confirmPaymentWebhookSchema = z.object({
  provider: z.string().trim().min(2).max(40),
  providerEventId: z.string().trim().min(3).max(150),
  transactionRef: z.string().trim().min(3).max(120),
  status: z.enum(['SUCCESS', 'FAILED', 'PENDING', 'CANCELLED']),
  paidAt: z.string().datetime().optional(),
  amount: z.coerce.number().positive().optional(),
  raw: z.any().optional(),
});

export const confirmCashPaymentSchema = z.object({
  paymentId: z.coerce.number().int().positive(),
  note: z.string().trim().max(500).optional(),
});

export default {
  initiatePaymentSchema,
  confirmPaymentWebhookSchema,
  confirmCashPaymentSchema,
  verifyPaymentOtpSchema,
};
