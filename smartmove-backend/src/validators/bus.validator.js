import { z } from 'zod';

const MAX_YEAR = new Date().getFullYear() + 1;

const optionalText = (max, message) =>
  z.preprocess(
    (value) => {
      if (typeof value !== 'string') return value;
      const trimmed = value.trim();
      return trimmed === '' ? undefined : trimmed;
    },
    z.string().max(max, message).optional(),
  );

const optionalInteger = (min, max, message) =>
  z.preprocess(
    (value) => (value === '' || value === null ? undefined : value),
    z.coerce.number().int(message).min(min, message).max(max, message).optional(),
  );

const booleanish = z.preprocess(
  (value) => {
    if (typeof value === 'boolean') return value;
    const normalized = String(value ?? '').trim().toLowerCase();
    if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
    if (['false', '0', 'no', 'off'].includes(normalized)) return false;
    return undefined;
  },
  z.boolean().optional(),
);

const plateNumber = z
  .string()
  .trim()
  .min(3, 'Plate number is required')
  .max(30, 'Plate number is too long')
  .regex(/^[A-Z0-9][A-Z0-9 -]{2,29}$/i, 'Enter a valid plate number')
  .transform((value) => value.replace(/\s+/g, ' ').toUpperCase());

const operationalStatus = z.enum(['ACTIVE', 'INACTIVE', 'MAINTENANCE']);

export const createBusSchema = z.object({
  plateNumber,
  manufacturer: optionalText(120, 'Manufacturer is too long'),
  model: optionalText(100, 'Model is too long'),
  busType: optionalText(80, 'Bus type is too long'),
  manufacturingYear: optionalInteger(
    1980,
    MAX_YEAR,
    `Manufacturing year must be between 1980 and ${MAX_YEAR}`,
  ),
  capacity: z.coerce
    .number()
    .int('Capacity must be a whole number')
    .min(1, 'Capacity must be at least 1 seat')
    .max(100, 'Capacity cannot exceed 100 seats'),
  description: optionalText(2000, 'Description is too long'),
  operationalStatus: operationalStatus.optional(),
  companyId: optionalInteger(1, Number.MAX_SAFE_INTEGER, 'Select a valid company').optional(),
});

export const updateBusSchema = createBusSchema.partial().extend({
  removePhoto: booleanish,
  removeDocument: booleanish,
});

export const busStatusSchema = z.object({
  status: operationalStatus,
});

export const verifyBusSchema = z.object({
  verificationStatus: z.enum(['PENDING', 'VERIFIED', 'REJECTED']),
  notes: optionalText(500, 'Verification notes are too long'),
});

export default {
  createBusSchema,
  updateBusSchema,
  busStatusSchema,
  verifyBusSchema,
};
