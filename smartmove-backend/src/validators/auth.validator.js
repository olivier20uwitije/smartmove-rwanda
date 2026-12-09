import { z } from 'zod';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password is too long');

export const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Email or phone number is required').max(190),
  password: z.string().min(1, 'Password is required').max(128),
});

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(160),
  email: z.string().trim().email('Enter a valid email address').max(190),
  phone: z
    .string()
    .trim()
    .min(9, 'Phone number is required')
    .max(30)
    .regex(/^\+?[0-9\s-]{9,15}$/, 'Enter a valid phone number'),
  password: passwordSchema,
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: passwordSchema,
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must be different from the current password',
    path: ['newPassword'],
  });

export default {
  loginSchema,
  registerSchema,
  changePasswordSchema,
};
