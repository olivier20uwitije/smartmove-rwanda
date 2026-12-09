import { Router } from 'express';
import * as registrationController from '../controllers/registration.controller.js';
import {
  authenticate,
  requirePermission,
  requireRole,
} from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validation.middleware.js';
import {
  createAdminInvitationSchema,
  createInvitationSchema,
  reviewCompanyApplicationSchema,
} from '../validators/registration.validator.js';

const router = Router();

router.use(authenticate);

router.get('/company-applications/me', registrationController.getMyCompanyApplication);
router.get(
  '/company-applications',
  requirePermission('companies.verify', 'companies.read'),
  registrationController.listCompanyApplications,
);
router.post(
  '/company-applications/:id/review',
  requirePermission('companies.verify'),
  validate(reviewCompanyApplicationSchema),
  registrationController.reviewCompanyApplication,
);

router.get(
  '/invitations',
  requirePermission('users.manage', 'users.read'),
  registrationController.listInvitations,
);
router.post(
  '/invitations',
  requirePermission('users.manage'),
  validate(createInvitationSchema),
  registrationController.createInvitation,
);
router.post(
  '/invitations/:id/resend',
  requirePermission('users.manage'),
  registrationController.resendInvitation,
);
router.post(
  '/invitations/:id/revoke',
  requirePermission('users.manage'),
  registrationController.revokeInvitation,
);
router.post(
  '/admin-invitations',
  requireRole('SUPER_ADMIN'),
  validate(createAdminInvitationSchema),
  registrationController.createAdminInvitation,
);

export default router;
