import { asyncHandler } from '../middleware/error.middleware.js';
import { sendSuccess } from '../utils/response.js';
import * as registrationService from '../services/registration.service.js';

export const listCompanyApplications = asyncHandler(async (req, res) => {
  const data = await registrationService.listCompanyApplications({
    auth: req.auth,
    query: req.query,
  });

  return sendSuccess(res, {
    message: 'Company applications loaded',
    data,
  });
});

export const getMyCompanyApplication = asyncHandler(async (req, res) => {
  const data = await registrationService.getMyCompanyApplication(req.auth);

  return sendSuccess(res, {
    message: data ? 'Company application loaded' : 'No company application found',
    data,
  });
});

export const reviewCompanyApplication = asyncHandler(async (req, res) => {
  const data = await registrationService.reviewCompanyApplication({
    applicationId: req.params.id,
    decision: req.body.decision,
    notes: req.body.notes,
    auth: req.auth,
    req,
  });

  return sendSuccess(res, {
    message:
      data.status === 'APPROVED'
        ? 'Company application approved'
        : 'Company application rejected',
    data,
  });
});

export const listInvitations = asyncHandler(async (req, res) => {
  const data = await registrationService.listInvitations({
    auth: req.auth,
    query: req.query,
  });

  return sendSuccess(res, {
    message: 'Invitations loaded',
    data,
  });
});

export const createInvitation = asyncHandler(async (req, res) => {
  const data = await registrationService.createInvitation({
    auth: req.auth,
    inviteeName: req.body.inviteeName,
    email: req.body.email,
    role: req.body.role,
    companyId: req.body.companyId,
    expiresInHours: req.body.expiresInHours,
    req,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Invitation created successfully',
    data,
  });
});

export const createAdminInvitation = asyncHandler(async (req, res) => {
  const data = await registrationService.createAdminInvitation({
    auth: req.auth,
    inviteeName: req.body.inviteeName,
    email: req.body.email,
    expiresInHours: req.body.expiresInHours,
    req,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Administrator invitation created successfully',
    data,
  });
});

export const resendInvitation = asyncHandler(async (req, res) => {
  const data = await registrationService.resendInvitation({
    auth: req.auth,
    invitationId: req.params.id,
    req,
  });

  return sendSuccess(res, {
    message: data.emailSent
      ? 'Invitation email sent'
      : 'Invitation link refreshed but email delivery failed',
    data,
  });
});

export const revokeInvitation = asyncHandler(async (req, res) => {
  const data = await registrationService.revokeInvitation({
    auth: req.auth,
    invitationId: req.params.id,
    req,
  });

  return sendSuccess(res, {
    message: 'Invitation revoked',
    data,
  });
});

export default {
  listCompanyApplications,
  getMyCompanyApplication,
  reviewCompanyApplication,
  listInvitations,
  createInvitation,
  createAdminInvitation,
  resendInvitation,
  revokeInvitation,
};
