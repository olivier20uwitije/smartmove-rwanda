import { Router } from 'express';
import * as paymentController from '../controllers/payment.controller.js';
import { authenticate, requirePermission } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  initiatePaymentSchema,
  confirmPaymentWebhookSchema,
  confirmCashPaymentSchema,
  verifyPaymentOtpSchema,
} from '../validators/payment.validator.js';

const router = Router();

router.get('/webhook/health', paymentController.webhookHealth);
router.post('/webhook/confirm', validate({ body: confirmPaymentWebhookSchema }), paymentController.confirmPaymentWebhook);

router.use(authenticate);

const paymentReadPermissions = [
  'payments.read_own',
  'payments.read_company',
  'payments.read_all',
  'bookings.create',
];

router.post('/initiate', requirePermission(...paymentReadPermissions), validate({ body: initiatePaymentSchema }), paymentController.initiatePayment);
router.post('/cash/confirm', requirePermission(...paymentReadPermissions), validate({ body: confirmCashPaymentSchema }), paymentController.confirmCashPayment);
router.get('/bookings/:bookingId/methods', requirePermission(...paymentReadPermissions), paymentController.bookingMethods);
router.post('/:paymentId/verify-otp', requirePermission(...paymentReadPermissions), validate({ body: verifyPaymentOtpSchema }), paymentController.confirmPaymentOtp);
router.get('/:paymentId', requirePermission(...paymentReadPermissions), paymentController.status);

export default router;
