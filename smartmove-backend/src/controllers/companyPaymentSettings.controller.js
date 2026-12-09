import { asyncHandler } from '../middleware/error.middleware.js';
import { sendSuccess } from '../utils/response.js';
import * as companyPaymentSettingsService from '../services/companyPaymentSettings.service.js';

export const list = asyncHandler(async (req, res) => {
  const data = await companyPaymentSettingsService.listCompanyPaymentSettings(req.auth, req.query);
  return sendSuccess(res, { message: 'Company payment settings loaded', data });
});

export const show = asyncHandler(async (req, res) => {
  const data = await companyPaymentSettingsService.getCompanyPaymentSetting(
    req.auth,
    req.params.provider,
    req.query,
  );
  return sendSuccess(res, { message: 'Payment provider settings loaded', data });
});

export const save = asyncHandler(async (req, res) => {
  const data = await companyPaymentSettingsService.saveCompanyPaymentSetting(
    req.auth,
    req.validated.body,
    req,
  );
  return sendSuccess(res, { message: 'Payment settings saved', data });
});

export const setEnabled = asyncHandler(async (req, res) => {
  const data = await companyPaymentSettingsService.setCompanyPaymentSettingEnabled(
    req.auth,
    req.validated.body,
    req,
  );
  return sendSuccess(res, { message: 'Payment settings updated', data });
});

export const revoke = asyncHandler(async (req, res) => {
  const data = await companyPaymentSettingsService.revokeCompanyPaymentSettingCredentials(
    req.auth,
    req.validated.body,
    req,
  );
  return sendSuccess(res, { message: 'Payment credentials revoked', data });
});

export const test = asyncHandler(async (req, res) => {
  const data = await companyPaymentSettingsService.testCompanyPaymentSetting(
    req.auth,
    req.validated.body,
    req,
  );
  return sendSuccess(res, { message: 'Payment provider connection test completed', data });
});

export default { list, show, save, setEnabled, revoke, test };
