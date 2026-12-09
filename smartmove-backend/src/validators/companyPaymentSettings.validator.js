import { z } from 'zod';

const provider = z.enum(['MTN_MOMO', 'AIRTEL_MONEY', 'BANK_OF_KIGALI', 'CARD', 'CASH']);
const environment = z.enum(['SANDBOX', 'PRODUCTION']);

const credentialValue = z.union([z.string(), z.number(), z.boolean(), z.null()]);

export const saveCompanyPaymentSettingSchema = z.object({
  companyId: z.coerce.number().int().positive().optional().nullable(),
  provider,
  environment: environment.optional().default('SANDBOX'),
  displayName: z.string().trim().max(120).optional().nullable(),
  enabled: z.boolean().optional(),
  rotate: z.boolean().optional(),
  credentials: z.record(credentialValue).optional().nullable(),
});

export const companyPaymentSettingActionSchema = z.object({
  companyId: z.coerce.number().int().positive().optional().nullable(),
  provider,
  environment: environment.optional().default('SANDBOX'),
});

export const setCompanyPaymentSettingEnabledSchema = companyPaymentSettingActionSchema.extend({
  enabled: z.boolean(),
});

export default {
  saveCompanyPaymentSettingSchema,
  companyPaymentSettingActionSchema,
  setCompanyPaymentSettingEnabledSchema,
};
