import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import {
  loginRateLimit,
  passwordResetRateLimit,
  registrationRateLimit,
} from '../middleware/rateLimit.middleware.js';
import { validate } from '../middleware/validation.middleware.js';
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
} from '../validators/auth.validator.js';
import {
  adminRegistrationSchema,
  companyRegistrationSchema,
  forgotPasswordSchema,
  passengerRegistrationSchema,
  resetPasswordSchema,
  staffRegistrationSchema,
} from '../validators/registration.validator.js';

const router = Router();

router.post('/login', loginRateLimit, validate(loginSchema), authController.login);

router.post(
  '/register',
  registrationRateLimit,
  validate(registerSchema),
  authController.register,
);
router.post(
  '/register/passenger',
  registrationRateLimit,
  validate(passengerRegistrationSchema),
  authController.registerPassenger,
);
router.post(
  '/register/company',
  registrationRateLimit,
  validate(companyRegistrationSchema),
  authController.registerCompany,
);
router.post(
  '/register/staff',
  registrationRateLimit,
  validate(staffRegistrationSchema),
  authController.registerStaff,
);
router.post(
  '/register/admin',
  registrationRateLimit,
  validate(adminRegistrationSchema),
  authController.registerAdmin,
);

router.get('/invitations/verify', registrationRateLimit, authController.verifyInvitation);

router.post(
  '/forgot-password',
  passwordResetRateLimit,
  validate(forgotPasswordSchema),
  authController.forgotPassword,
);
router.post(
  '/reset-password',
  passwordResetRateLimit,
  validate(resetPasswordSchema),
  authController.resetPassword,
);

router.get('/me', authenticate, authController.me);
router.post('/logout', authenticate, authController.logout);
router.post(
  '/change-password',
  authenticate,
  validate(changePasswordSchema),
  authController.changePassword,
);

export default router;
