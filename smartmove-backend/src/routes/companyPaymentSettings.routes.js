import { Router } from 'express';
import * as companyPaymentSettingsController from '../controllers/companyPaymentSettings.controller.js';
import { authenticate, requirePermission } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  saveCompanyPaymentSettingSchema,
  companyPaymentSettingActionSchema,
  setCompanyPaymentSettingEnabledSchema,
} from '../validators/companyPaymentSettings.validator.js';

const router = Router();

router.use(authenticate);

const readPermissions = [
  'payments.manage_company',
  'company.manage',
  'payments.read_company',
  'payments.read_all',
];
const writePermissions = ['payments.manage_company', 'company.manage'];

router.get('/', requirePermission(...readPermissions), companyPaymentSettingsController.list);

router.get('/:provider', requirePermission(...readPermissions), companyPaymentSettingsController.show);

router.put(
  '/',
  requirePermission(...writePermissions),
  validate({ body: saveCompanyPaymentSettingSchema }),
  companyPaymentSettingsController.save,
);

router.patch(
  '/enabled',
  requirePermission(...writePermissions),
  validate({ body: setCompanyPaymentSettingEnabledSchema }),
  companyPaymentSettingsController.setEnabled,
);

router.post(
  '/revoke',
  requirePermission(...writePermissions),
  validate({ body: companyPaymentSettingActionSchema }),
  companyPaymentSettingsController.revoke,
);

router.post(
  '/test',
  requirePermission(...writePermissions),
  validate({ body: companyPaymentSettingActionSchema }),
  companyPaymentSettingsController.test,
);

export default router;
