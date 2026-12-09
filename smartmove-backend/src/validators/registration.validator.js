import { z } from 'zod';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password is too long');

const phoneSchema = z
  .string()
  .trim()
  .min(9, 'Phone number is required')
  .max(30, 'Phone number is too long')
  .regex(/^\+?[0-9\s-]{9,15}$/, 'Enter a valid phone number');

const emailSchema = z
  .string()
  .trim()
  .email('Enter a valid email address')
  .max(190, 'Email address is too long');

const nameSchema = z.string().trim().min(2, 'Full name is required').max(160);

const passwordConfirmation = (data) => data.password === data.confirmPassword;

const PASSWORD_MISMATCH = {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
};

export const passengerRegistrationSchema = z
  .object({
    fullName: nameSchema,
    email: emailSchema,
    phone: phoneSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirm your password'),
    acceptTerms: z.literal(true, {
      errorMap: () => ({ message: 'You must accept the terms and conditions' }),
    }),
  })
  .refine(passwordConfirmation, PASSWORD_MISMATCH);

export const companyRegistrationSchema = z
  .object({
    ownerFullName: nameSchema,
    ownerEmail: emailSchema,
    ownerPhone: phoneSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirm your password'),
    companyName: z.string().trim().min(2, 'Company name is required').max(160),
    registrationNumber: z
      .string()
      .trim()
      .min(2, 'Company registration number is required')
      .max(100),
    companyEmail: emailSchema,
    companyPhone: phoneSchema,
    companyAddress: z.string().trim().min(5, 'Company address is required').max(255),
    companyDescription: z.string().trim().max(5000).optional().or(z.literal('')),
    supportingInformation: z.string().trim().max(5000).optional().or(z.literal('')),
    acceptTerms: z.literal(true, {
      errorMap: () => ({ message: 'You must accept the terms and conditions' }),
    }),
  })
  .refine(passwordConfirmation, PASSWORD_MISMATCH);

export const staffRegistrationSchema = z
  .object({
    fullName: nameSchema,
    email: emailSchema,
    phone: phoneSchema,
    invitationToken: z.string().trim().min(32, 'A valid invitation token is required').max(200),
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirm your password'),
    acceptTerms: z.literal(true, {
      errorMap: () => ({ message: 'You must accept the terms and conditions' }),
    }),
  })
  .refine(passwordConfirmation, PASSWORD_MISMATCH);

export const adminRegistrationSchema = staffRegistrationSchema;

export const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(3, 'Email or phone number is required').max(190),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(32, 'A valid reset token is required').max(200),
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirm your password'),
  })
  .refine(passwordConfirmation, PASSWORD_MISMATCH);

export const createInvitationSchema = z.object({
  inviteeName: z.string().trim().min(2, 'Invitee name is too short').max(160).optional().or(z.literal('')),
  email: emailSchema,
  role: z.string().trim().min(2).max(60),
  companyId: z.union([z.coerce.number().int().positive(), z.string().trim()]).optional(),
  expiresInHours: z.coerce.number().int().min(1).max(168).default(72),
});

export const createAdminInvitationSchema = createInvitationSchema.omit({
  role: true,
  companyId: true,
});

export const reviewCompanyApplicationSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
});

export default {
  passengerRegistrationSchema,
  companyRegistrationSchema,
  staffRegistrationSchema,
  adminRegistrationSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  createInvitationSchema,
  createAdminInvitationSchema,
  reviewCompanyApplicationSchema,
};
