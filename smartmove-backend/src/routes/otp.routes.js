import { Router } from 'express';
import * as otpController from '../controllers/otp.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { requestOtpSchema, verifyOtpSchema } from '../validators/otp.validator.js';

const router = Router();

router.use(authenticate);
router.post('/request', validate({ body: requestOtpSchema }), otpController.request);
router.post('/verify', validate({ body: verifyOtpSchema }), otpController.verify);

export default router;
