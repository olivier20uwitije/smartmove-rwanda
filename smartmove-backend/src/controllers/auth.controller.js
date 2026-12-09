import { asyncHandler } from '../middleware/error.middleware.js';
import { sendSuccess } from '../utils/response.js';
import { resetLoginRateLimit } from '../middleware/rateLimit.middleware.js';
import * as authService from '../services/auth.service.js';
import * as registrationService from '../services/registration.service.js';

export const login = asyncHandler(async (req, res) => {
  const result = await authService.login({
    identifier: req.body.identifier,
    password: req.body.password,
    req,
  });

  resetLoginRateLimit(req);

  return sendSuccess(res, {
    message: 'Signed in successfully',
    data: result,
  });
});

export const register = asyncHandler(async (req, res) => {
  const result = await registrationService.registerPassenger({
    fullName: req.body.fullName,
    email: req.body.email,
    phone: req.body.phone,
    password: req.body.password,
    acceptTerms: req.body.acceptTerms !== false,
    req,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Account created successfully',
    data: result,
  });
});

export const registerPassenger = asyncHandler(async (req, res) => {
  const result = await registrationService.registerPassenger({
    fullName: req.body.fullName,
    email: req.body.email,
    phone: req.body.phone,
    password: req.body.password,
    acceptTerms: req.body.acceptTerms,
    req,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Passenger account created successfully',
    data: result,
  });
});

export const registerCompany = asyncHandler(async (req, res) => {
  const result = await registrationService.registerCompany({
    ownerFullName: req.body.ownerFullName,
    ownerEmail: req.body.ownerEmail,
    ownerPhone: req.body.ownerPhone,
    password: req.body.password,
    companyName: req.body.companyName,
    registrationNumber: req.body.registrationNumber,
    companyEmail: req.body.companyEmail,
    companyPhone: req.body.companyPhone,
    companyAddress: req.body.companyAddress,
    companyDescription: req.body.companyDescription,
    supportingInformation: req.body.supportingInformation,
    acceptTerms: req.body.acceptTerms,
    req,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Company application submitted successfully',
    data: result,
  });
});

export const registerStaff = asyncHandler(async (req, res) => {
  const result = await registrationService.registerStaff({
    invitationToken: req.body.invitationToken,
    fullName: req.body.fullName,
    email: req.body.email,
    phone: req.body.phone,
    password: req.body.password,
    acceptTerms: req.body.acceptTerms,
    req,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Staff account created successfully',
    data: result,
  });
});

export const registerAdmin = asyncHandler(async (req, res) => {
  const result = await registrationService.registerAdmin({
    invitationToken: req.body.invitationToken,
    fullName: req.body.fullName,
    email: req.body.email,
    phone: req.body.phone,
    password: req.body.password,
    acceptTerms: req.body.acceptTerms,
    req,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Administrator account provisioned successfully',
    data: result,
  });
});

export const verifyInvitation = asyncHandler(async (req, res) => {
  const data = await registrationService.verifyInvitationToken(
    req.query.token || req.body?.token,
  );

  return sendSuccess(res, {
    message: 'Invitation is valid',
    data,
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const result = await registrationService.forgotPassword({
    identifier: req.body.identifier,
    req,
  });

  return sendSuccess(res, {
    message: result.message,
    data: {
      expiresAt: result.expiresAt || null,
      resetToken: result.resetToken || null,
      resetPath: result.resetPath || null,
    },
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const result = await registrationService.resetPassword({
    token: req.body.token,
    password: req.body.password,
    req,
  });

  return sendSuccess(res, {
    message: 'Password reset successfully. Please sign in with your new password.',
    data: result,
  });
});

export const me = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    message: 'Authenticated session',
    data: {
      user: req.auth.user,
      session: {
        id: req.auth.sessionId,
        companyId: req.auth.companyId,
      },
    },
  });
});

export const logout = asyncHandler(async (req, res) => {
  const result = await authService.logout({
    userId: req.auth.userId,
    sessionId: req.auth.sessionId,
    req,
  });

  return sendSuccess(res, {
    message: 'Signed out successfully',
    data: result,
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  const result = await authService.changePassword({
    userId: req.auth.userId,
    currentPassword: req.body.currentPassword,
    newPassword: req.body.newPassword,
    req,
  });

  return sendSuccess(res, {
    message: 'Password changed. Please sign in again.',
    data: result,
  });
});

export default {
  login,
  register,
  registerPassenger,
  registerCompany,
  registerStaff,
  registerAdmin,
  verifyInvitation,
  forgotPassword,
  resetPassword,
  me,
  logout,
  changePassword,
};
