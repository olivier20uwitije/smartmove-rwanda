import { asyncHandler } from '../middleware/error.middleware.js';
import { sendSuccess } from '../utils/response.js';
import * as otpService from '../services/otp.service.js';

export const request = asyncHandler(async (req, res) => {
  const data = await otpService.requestOtp({
    auth: req.auth,
    purpose: req.validated.body.purpose,
    paymentId: req.validated.body.paymentId,
    req,
  });
  return sendSuccess(res, { message: 'Verification code requested', data });
});

export const verify = asyncHandler(async (req, res) => {
  const data = await otpService.verifyOtp({
    auth: req.auth,
    purpose: req.validated.body.purpose,
    code: req.validated.body.code,
    paymentId: req.validated.body.paymentId,
    req,
  });
  return sendSuccess(res, { message: 'Verification code confirmed', data });
});

export default { request, verify };
