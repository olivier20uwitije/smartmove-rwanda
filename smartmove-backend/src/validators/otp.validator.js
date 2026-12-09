import { z } from 'zod';

const purpose = z.enum(['PAYMENT_CONFIRMATION', 'EMAIL_VERIFICATION', 'PHONE_VERIFICATION']);

export const requestOtpSchema = z.object({
  purpose,
  paymentId: z.coerce.number().int().positive().optional().nullable(),
});

export const verifyOtpSchema = z.object({
  purpose,
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code'),
  paymentId: z.coerce.number().int().positive().optional().nullable(),
});

export default { requestOtpSchema, verifyOtpSchema };
