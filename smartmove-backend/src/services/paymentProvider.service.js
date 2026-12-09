import crypto from 'node:crypto';
import { AppError } from '../utils/response.js';
import { env } from '../config/env.js';
import { maskSecret, safeEqual } from '../utils/encryption.js';

export const PROVIDERS = Object.freeze({
  MTN_MOMO: {
    key: 'MTN_MOMO',
    label: 'MTN Mobile Money',
    methods: ['MTN_MOMO'],
    requiresPhone: true,
    requiresOtp: true,
    credentialFields: [
      'subscriptionKey',
      'apiUser',
      'apiKey',
      'targetEnvironment',
      'baseUrl',
      'callbackHost',
      'currency',
      'webhookSecret',
      'signatureHeader',
    ],
    requiredFields: ['subscriptionKey', 'apiUser', 'apiKey'],
    identifyingFields: ['apiUser'],
  },
  AIRTEL_MONEY: {
    key: 'AIRTEL_MONEY',
    label: 'Airtel Money',
    methods: ['AIRTEL_MONEY'],
    requiresPhone: true,
    requiresOtp: true,
    credentialFields: [
      'clientId',
      'clientSecret',
      'baseUrl',
      'country',
      'currency',
      'webhookSecret',
      'signatureHeader',
    ],
    requiredFields: ['clientId', 'clientSecret'],
    identifyingFields: ['clientId'],
  },
  BANK_OF_KIGALI: {
    key: 'BANK_OF_KIGALI',
    label: 'Bank of Kigali',
    methods: ['BANK_TRANSFER'],
    requiresPhone: false,
    requiresOtp: true,
    credentialFields: [
      'clientId',
      'clientSecret',
      'merchantId',
      'accountNumber',
      'baseUrl',
      'currency',
      'webhookSecret',
      'signatureHeader',
    ],
    requiredFields: ['clientId', 'clientSecret', 'merchantId'],
    identifyingFields: ['merchantId', 'accountNumber', 'clientId'],
  },
  CARD: {
    key: 'CARD',
    label: 'Card payment',
    methods: ['CARD'],
    requiresPhone: false,
    requiresOtp: true,
    credentialFields: [
      'merchantId',
      'apiKey',
      'baseUrl',
      'currency',
      'webhookSecret',
      'signatureHeader',
    ],
    requiredFields: ['merchantId', 'apiKey'],
    identifyingFields: ['merchantId'],
  },
  CASH: {
    key: 'CASH',
    label: 'Cash at agent',
    methods: ['CASH'],
    requiresPhone: false,
    requiresOtp: false,
    credentialFields: [],
    requiredFields: [],
    identifyingFields: [],
  },
});

const METHOD_PROVIDER_MAP = Object.freeze({
  MOMO: 'MTN_MOMO',
  MTN_MOMO: 'MTN_MOMO',
  AIRTEL_MONEY: 'AIRTEL_MONEY',
  BANK_TRANSFER: 'BANK_OF_KIGALI',
  CARD: 'CARD',
  CASH: 'CASH',
});

const PROVIDER_ALIASES = Object.freeze({
  MTN: 'MTN_MOMO',
  MOMO: 'MTN_MOMO',
  MTNMOBILEMONEY: 'MTN_MOMO',
  MTN_MOBILE_MONEY: 'MTN_MOMO',
  AIRTEL: 'AIRTEL_MONEY',
  AIRTELMONEY: 'AIRTEL_MONEY',
  BK: 'BANK_OF_KIGALI',
  BANKOFKIGALI: 'BANK_OF_KIGALI',
  BANK: 'BANK_OF_KIGALI',
});

export function normalizeProviderKey(provider) {
  const key = String(provider || '').trim().toUpperCase();
  if (!key) return '';
  return PROVIDER_ALIASES[key] || key;
}

export function getProviderDefinition(provider) {
  return PROVIDERS[normalizeProviderKey(provider)] || null;
}

export function getProviderForMethod(method) {
  const key = METHOD_PROVIDER_MAP[String(method || '').toUpperCase()];
  return key ? PROVIDERS[key] : null;
}

export function getProviderForPaymentMethod(method) {
  const key = METHOD_PROVIDER_MAP[String(method || '').toUpperCase()];
  return key || 'MTN_MOMO';
}

export function listProviderDefinitions() {
  return Object.values(PROVIDERS).map((provider) => ({
    key: provider.key,
    label: provider.label,
    methods: provider.methods,
    requiresPhone: provider.requiresPhone,
    requiresOtp: provider.requiresOtp,
    credentialFields: provider.credentialFields,
    requiredFields: provider.requiredFields,
  }));
}

export function sanitizeCredentials(provider, raw) {
  const definition = getProviderDefinition(provider);
  if (!definition) throw new AppError('Unsupported payment provider', 400);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new AppError('Credentials must be an object', 400);
  }

  const allowed = new Set(definition.credentialFields);
  const unknown = Object.keys(raw).filter((key) => !allowed.has(key));
  if (unknown.length > 0) {
    throw new AppError(`Unsupported credential fields: ${unknown.join(', ')}`, 400);
  }

  const credentials = {};
  for (const key of definition.credentialFields) {
    const value = raw[key];
    if (value == null || value === '') continue;
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
      throw new AppError(`Credential ${key} must be a string`, 400);
    }
    const text = String(value).trim();
    if (!text) continue;
    if (text.length > 500) throw new AppError(`Credential ${key} is too long`, 400);
    credentials[key] = text;
  }

  return credentials;
}

export function missingRequiredFields(provider, credentials) {
  const definition = getProviderDefinition(provider);
  if (!definition) return [];
  return definition.requiredFields.filter((field) => !credentials?.[field]);
}

export function buildCredentialPreview(provider, credentials) {
  const definition = getProviderDefinition(provider);
  if (!definition) return { fields: [], masked: {} };
  const fields = definition.credentialFields.filter((field) => Boolean(credentials?.[field]));
  const masked = {};
  for (const field of definition.identifyingFields) {
    if (credentials?.[field]) masked[field] = maskSecret(credentials[field]);
  }
  const safe = {};
  for (const field of ['targetEnvironment', 'currency', 'country', 'signatureHeader']) {
    if (credentials?.[field]) safe[field] = credentials[field];
  }
  return { fields, masked, safe };
}

export function verifyWebhookSignature({ provider, credentials, headers, rawBody }) {
  const definition = getProviderDefinition(provider);
  if (!definition) return { valid: false, reason: 'UNKNOWN_PROVIDER' };

  const secret = credentials?.webhookSecret;
  if (!secret) return { valid: false, reason: 'WEBHOOK_SECRET_NOT_CONFIGURED' };

  const headerName = String(credentials?.signatureHeader || 'x-signature').toLowerCase();
  const provided = headers?.[headerName] || headers?.[headerName.replace(/^x-/, '')] || '';
  if (!provided) return { valid: false, reason: 'MISSING_SIGNATURE' };

  const timestamp = headers?.[`${headerName}-timestamp`] || headers?.['x-webhook-timestamp'];
  if (timestamp) {
    const seconds = Number(timestamp);
    if (!Number.isFinite(seconds)) return { valid: false, reason: 'INVALID_TIMESTAMP' };
    const age = Math.abs(Date.now() / 1000 - seconds);
    if (age > env.PAYMENT_WEBHOOK_TOLERANCE_SECONDS) {
      return { valid: false, reason: 'TIMESTAMP_OUT_OF_TOLERANCE' };
    }
  }

  const body = typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody ?? {});
  const payload = timestamp ? `${timestamp}.${body}` : body;
  const expectedHex = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const expectedBase64 = crypto.createHmac('sha256', secret).update(payload).digest('base64');
  const normalized = String(provided).trim().replace(/^sha256=/i, '');

  const valid =
    safeEqual(normalized.toLowerCase(), expectedHex.toLowerCase()) ||
    safeEqual(normalized, expectedBase64);

  return { valid, reason: valid ? 'OK' : 'SIGNATURE_MISMATCH' };
}

export function isSandboxEnvironment(environment) {
  return String(environment || '').toUpperCase() !== 'PRODUCTION';
}

export function initiateProviderPayment({ provider, environment, credentials, payment, phone }) {
  const definition = getProviderDefinition(provider);
  if (!definition) throw new AppError('Unsupported payment provider', 400);

  if (provider === 'CASH') {
    return {
      mode: 'CASH',
      providerRef: null,
      otpRequired: false,
      nextStep:
        'Cash payment recorded as pending. A company agent must confirm receipt before the ticket is marked paid.',
    };
  }

  const sandbox = env.PAYMENT_SANDBOX_MODE && isSandboxEnvironment(environment);
  if (!sandbox) {
    const missing = missingRequiredFields(provider, credentials);
    if (missing.length > 0) {
      throw new AppError(
        `${definition.label} is not fully configured. Missing: ${missing.join(', ')}`,
        409,
      );
    }
    throw new AppError(
      `${definition.label} live integration requires the provider's official API documentation and credentials. Sandbox mode is available now.`,
      503,
    );
  }

  if (definition.requiresPhone && !phone) {
    throw new AppError(`${definition.label} requires a mobile money phone number`, 400);
  }

  const providerRef = `SANDBOX-${provider}-${payment.transaction_ref}`;
  return {
    mode: 'SANDBOX',
    providerRef,
    otpRequired: definition.requiresOtp,
    nextStep: definition.requiresOtp
      ? `Sandbox ${definition.label} payment created. Request a verification code to complete the payment.`
      : `Sandbox ${definition.label} payment created.`,
  };
}

export function testProviderConnection({ provider, environment, credentials }) {
  const definition = getProviderDefinition(provider);
  if (!definition) return { ok: false, reason: 'UNKNOWN_PROVIDER' };
  if (provider === 'CASH') {
    return { ok: true, mode: 'MANUAL', message: 'Cash payments require agent confirmation.' };
  }
  if (env.PAYMENT_SANDBOX_MODE && isSandboxEnvironment(environment)) {
    return {
      ok: true,
      mode: 'SANDBOX',
      message: 'Sandbox simulation is active. No live provider request was sent.',
    };
  }
  const missing = missingRequiredFields(provider, credentials);
  if (missing.length > 0) {
    return { ok: false, mode: 'LIVE', reason: 'MISSING_CREDENTIALS', missing };
  }
  return {
    ok: false,
    mode: 'LIVE',
    reason: 'LIVE_INTEGRATION_UNAVAILABLE',
    message:
      'Live connection testing requires the provider official API documentation, endpoints, and onboarding credentials.',
  };
}

export function resolveProviderForMethod(method) {
  return METHOD_PROVIDER_MAP[String(method || '').toUpperCase()] || null;
}

export default {
  PROVIDERS,
  normalizeProviderKey,
  getProviderDefinition,
  getProviderForMethod,
  getProviderForPaymentMethod,
  listProviderDefinitions,
  sanitizeCredentials,
  missingRequiredFields,
  buildCredentialPreview,
  verifyWebhookSignature,
  initiateProviderPayment,
  testProviderConnection,
  resolveProviderForMethod,
  isSandboxEnvironment,
};
