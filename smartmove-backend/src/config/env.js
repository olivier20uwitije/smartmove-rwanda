import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const envFilePath = path.resolve(currentDirectory, '../../.env');

dotenv.config({ path: envFilePath });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  DATABASE_URL: z
    .string({ required_error: 'DATABASE_URL is required' })
    .trim()
    .min(1, 'DATABASE_URL is required'),
  CORS_ORIGIN: z.string().trim().default('http://localhost:3000'),
  JWT_SECRET: z.string().trim().min(32).optional(),
  JWT_EXPIRES_IN: z.string().trim().default('8h'),
  JWT_ISSUER: z.string().trim().default('smartmove-rwanda'),
  SMTP_HOST: z.string().trim().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z.preprocess((value) => {
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (normalized === 'true') return true;
      if (normalized === 'false') return false;
    }
    return value;
  }, z.boolean()).default(false),
  SMTP_USER: z.string().trim().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().trim().optional(),
  EMAIL_REPLY_TO: z.string().trim().optional(),
  FRONTEND_URL: z.string().trim().default('http://localhost:5173'),
  PAYMENT_WEBHOOK_SECRET: z.string().trim().optional(),
  PAYMENT_ENCRYPTION_KEY: z.string().trim().optional(),
  PAYMENT_SANDBOX_MODE: z.preprocess((value) => {
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (normalized === 'true') return true;
      if (normalized === 'false') return false;
    }
    return value;
  }, z.boolean()).default(true),
  PAYMENT_OTP_TTL_MINUTES: z.coerce.number().int().min(1).max(60).default(10),
  PAYMENT_OTP_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(20).default(5),
  PAYMENT_OTP_RESEND_SECONDS: z.coerce.number().int().min(10).max(600).default(60),
  PAYMENT_OTP_WINDOW_MINUTES: z.coerce.number().int().min(1).max(120).default(15),
  PAYMENT_OTP_MAX_PER_WINDOW: z.coerce.number().int().min(1).max(50).default(5),
  PAYMENT_OTP_HASH_PEPPER: z.string().trim().optional(),
  PAYMENT_WEBHOOK_TOLERANCE_SECONDS: z.coerce.number().int().min(30).max(3600).default(300),
  UPLOAD_DIR: z.string().trim().default('uploads'),
  MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(20).default(5),
  RESEND_API_KEY: z.string().trim().optional(),
  S3_BUCKET: z.string().trim().optional(),
  S3_REGION: z.string().trim().default('auto'),
  S3_ENDPOINT: z.string().trim().optional(),
  S3_ACCESS_KEY_ID: z.string().trim().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_PUBLIC_BASE_URL: z.string().trim().optional(),
  S3_FORCE_PATH_STYLE: z.preprocess((value) => {
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (normalized === 'true') return true;
      if (normalized === 'false') return false;
    }
    return value;
  }, z.boolean()).default(true),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.') || 'ENV'}: ${issue.message}`)
    .join('; ');

  throw new Error(`Invalid environment configuration: ${details}`);
}

const isProductionEnv = parsed.data.NODE_ENV === 'production';
const jwtSecret =
  parsed.data.JWT_SECRET ||
  (isProductionEnv
    ? null
    : 'smartmove-local-development-jwt-secret-change-before-production');

if (!jwtSecret) {
  throw new Error('JWT_SECRET is required in production');
}

export const env = Object.freeze({
  ...parsed.data,
  JWT_SECRET: jwtSecret,
});

export const isProduction = env.NODE_ENV === 'production';
export const isDevelopment = env.NODE_ENV === 'development';
export const isTest = env.NODE_ENV === 'test';
