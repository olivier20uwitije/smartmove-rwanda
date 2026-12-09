import { prisma } from '../config/database.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/response.js';
import { recordAudit } from './audit.service.js';
import { decryptJson, encryptJson } from '../utils/encryption.js';
import {
  buildCredentialPreview,
  getProviderDefinition,
  listProviderDefinitions,
  missingRequiredFields,
  sanitizeCredentials,
  testProviderConnection,
} from './paymentProvider.service.js';

const GLOBAL_ROLES = ['SUPER_ADMIN', 'ADMIN'];
const ENVIRONMENTS = ['SANDBOX', 'PRODUCTION'];

function num(value) {
  return value == null ? null : Number(value);
}

function toCompanyId(value) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) throw new AppError('Invalid company id', 400);
  return BigInt(parsed);
}

function parsePreview(value) {
  if (!value) return { fields: [], masked: {}, safe: {} };
  try {
    const parsed = JSON.parse(value);
    return {
      fields: Array.isArray(parsed.fields) ? parsed.fields : [],
      masked: parsed.masked && typeof parsed.masked === 'object' ? parsed.masked : {},
      safe: parsed.safe && typeof parsed.safe === 'object' ? parsed.safe : {},
    };
  } catch {
    return { fields: [], masked: {}, safe: {} };
  }
}

function serializeSetting(setting) {
  const provider = getProviderDefinition(setting.provider);
  const preview = parsePreview(setting.config_preview);
  return {
    id: num(setting.id),
    companyId: num(setting.company_id),
    provider: setting.provider,
    label: provider?.label || setting.provider,
    environment: setting.environment,
    displayName: setting.display_name,
    enabled: Boolean(setting.enabled),
    status: setting.status,
    hasCredentials: Boolean(setting.config_encrypted),
    configuredFields: preview.fields,
    masked: preview.masked,
    safe: preview.safe,
    lastVerifiedAt: setting.last_verified_at,
    lastError: setting.last_error,
    createdAt: setting.created_at,
    updatedAt: setting.updated_at,
  };
}

function resolveCompanyTarget(auth, requestedCompanyId) {
  if (!auth) throw new AppError('Authentication is required', 401);
  const isGlobal = GLOBAL_ROLES.includes(auth.roleKey);
  const requested = requestedCompanyId ? toCompanyId(requestedCompanyId) : null;

  if (isGlobal) {
    if (!requested) throw new AppError('A company must be selected', 400);
    return requested;
  }

  if (!auth.companyId) throw new AppError('A company context is required', 403);
  const own = toCompanyId(auth.companyId);
  if (requested && requested !== own) {
    throw new AppError('You cannot manage payment settings for another company', 403);
  }
  return own;
}

function normalizeEnvironment(value) {
  const normalized = String(value || 'SANDBOX').toUpperCase();
  if (!ENVIRONMENTS.includes(normalized)) throw new AppError('Invalid environment', 400);
  return normalized;
}

function mergeCredentials(existing, raw, rotate) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return existing;
  }
  const next = rotate ? {} : { ...existing };
  for (const [key, value] of Object.entries(raw)) {
    if (value === null || value === '' || value === undefined) {
      delete next[key];
    } else {
      next[key] = value;
    }
  }
  return next;
}

function computeStatus({ enabled, environment, provider, credentials }) {
  if (!enabled) return 'DISABLED';
  if (provider === 'CASH') return 'ACTIVE';
  if (environment !== 'PRODUCTION') return 'ACTIVE';
  return missingRequiredFields(provider, credentials).length > 0 ? 'PENDING' : 'ACTIVE';
}

export async function listCompanyPaymentSettings(auth, query = {}) {
  const companyId = resolveCompanyTarget(auth, query.companyId);
  const settings = await prisma.company_payment_settings.findMany({
    where: { company_id: companyId },
    orderBy: [{ provider: 'asc' }, { environment: 'asc' }],
  });

  const configured = new Map(
    settings.map((row) => [`${row.provider}:${row.environment}`, row]),
  );

  return {
    companyId: num(companyId),
    sandboxMode: env.PAYMENT_SANDBOX_MODE,
    providers: listProviderDefinitions().map((provider) => ({
      ...provider,
      configurations: ENVIRONMENTS.map((environment) => {
        const row = configured.get(`${provider.key}:${environment}`);
        return row ? serializeSetting(row) : null;
      }),
    })),
    settings: settings.map(serializeSetting),
  };
}

export async function getCompanyPaymentSetting(auth, provider, query = {}) {
  const definition = getProviderDefinition(provider);
  if (!definition) throw new AppError('Unsupported payment provider', 400);
  const companyId = resolveCompanyTarget(auth, query.companyId);
  const environment = query.environment ? normalizeEnvironment(query.environment) : null;

  const setting = await prisma.company_payment_settings.findFirst({
    where: {
      company_id: companyId,
      provider: definition.key,
      ...(environment ? { environment } : {}),
    },
    orderBy: { environment: 'asc' },
  });

  if (!setting) throw new AppError('Payment settings were not found for this provider', 404);
  return serializeSetting(setting);
}

export async function saveCompanyPaymentSetting(auth, payload, req = null) {
  const definition = getProviderDefinition(payload.provider);
  if (!definition) throw new AppError('Unsupported payment provider', 400);

  const companyId = resolveCompanyTarget(auth, payload.companyId);
  const environment = normalizeEnvironment(payload.environment);
  const enabled = payload.enabled === undefined ? true : Boolean(payload.enabled);
  const rotate = Boolean(payload.rotate);

  const existing = await prisma.company_payment_settings.findUnique({
    where: {
      company_id_provider_environment: {
        company_id: companyId,
        provider: definition.key,
        environment,
      },
    },
  });

  const existingCredentials = existing?.config_encrypted
    ? decryptJson(existing.config_encrypted, {})
    : {};
  const merged = mergeCredentials(existingCredentials, payload.credentials, rotate);
  const credentials = sanitizeCredentials(definition.key, merged);
  const missing = missingRequiredFields(definition.key, credentials);
  const status = computeStatus({
    enabled,
    environment,
    provider: definition.key,
    credentials,
  });
  const preview = buildCredentialPreview(definition.key, credentials);
  const encrypted = encryptJson(credentials);

  const data = {
    company_id: companyId,
    provider: definition.key,
    environment,
    display_name: payload.displayName ? String(payload.displayName).trim().slice(0, 120) : null,
    enabled,
    status,
    config_encrypted: encrypted,
    config_preview: JSON.stringify(preview),
    last_error:
      enabled && environment === 'PRODUCTION' && missing.length > 0
        ? `Missing credentials: ${missing.join(', ')}`
        : null,
    updated_by: auth.userId ? BigInt(auth.userId) : null,
  };

  const saved = existing
    ? await prisma.company_payment_settings.update({
        where: { id: existing.id },
        data,
      })
    : await prisma.company_payment_settings.create({
        data: {
          ...data,
          created_by: auth.userId ? BigInt(auth.userId) : null,
        },
      });

  const action = existing
    ? rotate
      ? 'PAYMENT_SETTINGS_CREDENTIALS_ROTATED'
      : 'PAYMENT_SETTINGS_UPDATED'
    : 'PAYMENT_SETTINGS_CREATED';

  await recordAudit({
    userId: auth.userId,
    action,
    entityType: 'company_payment_settings',
    entityId: saved.id,
    details: {
      companyId: num(companyId),
      provider: definition.key,
      environment,
      enabled,
      status,
      fields: preview.fields,
      missingFields: missing,
      rotated: rotate,
    },
    req,
  });

  return { ...serializeSetting(saved), missingFields: missing };
}

export async function setCompanyPaymentSettingEnabled(auth, payload, req = null) {
  const definition = getProviderDefinition(payload.provider);
  if (!definition) throw new AppError('Unsupported payment provider', 400);
  const companyId = resolveCompanyTarget(auth, payload.companyId);
  const environment = normalizeEnvironment(payload.environment);

  const existing = await prisma.company_payment_settings.findUnique({
    where: {
      company_id_provider_environment: {
        company_id: companyId,
        provider: definition.key,
        environment,
      },
    },
  });
  if (!existing) throw new AppError('Payment settings were not found for this provider', 404);

  const enabled = Boolean(payload.enabled);
  const credentials = existing.config_encrypted
    ? sanitizeCredentials(definition.key, decryptJson(existing.config_encrypted, {}))
    : {};
  const status = computeStatus({ enabled, environment, provider: definition.key, credentials });

  const updated = await prisma.company_payment_settings.update({
    where: { id: existing.id },
    data: {
      enabled,
      status,
      updated_by: auth.userId ? BigInt(auth.userId) : null,
    },
  });

  await recordAudit({
    userId: auth.userId,
    action: enabled ? 'PAYMENT_SETTINGS_ENABLED' : 'PAYMENT_SETTINGS_DISABLED',
    entityType: 'company_payment_settings',
    entityId: updated.id,
    details: { companyId: num(companyId), provider: definition.key, environment, enabled, status },
    req,
  });

  return serializeSetting(updated);
}

export async function revokeCompanyPaymentSettingCredentials(auth, payload, req = null) {
  const definition = getProviderDefinition(payload.provider);
  if (!definition) throw new AppError('Unsupported payment provider', 400);
  const companyId = resolveCompanyTarget(auth, payload.companyId);
  const environment = normalizeEnvironment(payload.environment);

  const existing = await prisma.company_payment_settings.findUnique({
    where: {
      company_id_provider_environment: {
        company_id: companyId,
        provider: definition.key,
        environment,
      },
    },
  });
  if (!existing) throw new AppError('Payment settings were not found for this provider', 404);

  const updated = await prisma.company_payment_settings.update({
    where: { id: existing.id },
    data: {
      enabled: false,
      status: 'DISABLED',
      config_encrypted: null,
      config_preview: JSON.stringify({ fields: [], masked: {}, safe: {} }),
      last_error: 'Credentials revoked by administrator',
      updated_by: auth.userId ? BigInt(auth.userId) : null,
    },
  });

  await recordAudit({
    userId: auth.userId,
    action: 'PAYMENT_SETTINGS_CREDENTIALS_REVOKED',
    entityType: 'company_payment_settings',
    entityId: updated.id,
    details: { companyId: num(companyId), provider: definition.key, environment },
    req,
  });

  return serializeSetting(updated);
}

export async function testCompanyPaymentSetting(auth, payload, req = null) {
  const definition = getProviderDefinition(payload.provider);
  if (!definition) throw new AppError('Unsupported payment provider', 400);
  const companyId = resolveCompanyTarget(auth, payload.companyId);
  const environment = normalizeEnvironment(payload.environment);

  const existing = await prisma.company_payment_settings.findUnique({
    where: {
      company_id_provider_environment: {
        company_id: companyId,
        provider: definition.key,
        environment,
      },
    },
  });
  if (!existing) throw new AppError('Payment settings were not found for this provider', 404);

  const credentials = existing.config_encrypted
    ? decryptJson(existing.config_encrypted, {})
    : {};
  const result = testProviderConnection({ provider: definition.key, environment, credentials });

  await prisma.company_payment_settings.update({
    where: { id: existing.id },
    data: {
      last_verified_at: result.ok ? new Date() : existing.last_verified_at,
      last_error: result.ok ? null : result.message || result.reason || 'Connection test failed',
      updated_by: auth.userId ? BigInt(auth.userId) : null,
    },
  });

  await recordAudit({
    userId: auth.userId,
    action: 'PAYMENT_SETTINGS_CONNECTION_TESTED',
    entityType: 'company_payment_settings',
    entityId: existing.id,
    details: {
      companyId: num(companyId),
      provider: definition.key,
      environment,
      ok: result.ok,
      reason: result.reason || null,
    },
    req,
  });

  return result;
}

export async function getEnabledPaymentMethodsForCompany(companyId) {
  const id = toCompanyId(companyId);
  const settings = await prisma.company_payment_settings.findMany({
    where: { company_id: id, enabled: true },
    orderBy: [{ provider: 'asc' }, { environment: 'asc' }],
  });

  const byMethod = new Map();
  for (const setting of settings) {
    const definition = getProviderDefinition(setting.provider);
    if (!definition || definition.key === 'CASH') continue;
    for (const method of definition.methods) {
      if (byMethod.has(method)) continue;
      byMethod.set(method, {
        method,
        provider: definition.key,
        label: definition.label,
        environment: setting.environment,
        requiresPhone: definition.requiresPhone,
        requiresOtp: definition.requiresOtp,
        settingId: num(setting.id),
      });
    }
  }

  const methods = [...byMethod.values()];
  const hasCash = settings.some((setting) => setting.provider === 'CASH');
  if (hasCash || methods.length === 0 || env.PAYMENT_SANDBOX_MODE) {
    methods.push({
      method: 'CASH',
      provider: 'CASH',
      label: 'Cash at agent',
      environment: 'MANUAL',
      requiresPhone: false,
      requiresOtp: false,
      settingId: null,
    });
  }

  return methods;
}

export async function resolveCompanySetting(companyId, provider, { includeDisabled = false } = {}) {
  const id = toCompanyId(companyId);
  const environments = env.PAYMENT_SANDBOX_MODE
    ? ['SANDBOX', 'PRODUCTION']
    : ['PRODUCTION', 'SANDBOX'];

  for (const environment of environments) {
    const setting = await prisma.company_payment_settings.findFirst({
      where: {
        company_id: id,
        provider,
        environment,
        ...(includeDisabled ? {} : { enabled: true }),
      },
    });
    if (setting) {
      return {
        setting,
        credentials: setting.config_encrypted
          ? decryptJson(setting.config_encrypted, {})
          : {},
      };
    }
  }

  return null;
}

export default {
  listCompanyPaymentSettings,
  getCompanyPaymentSetting,
  saveCompanyPaymentSetting,
  setCompanyPaymentSettingEnabled,
  revokeCompanyPaymentSettingCredentials,
  testCompanyPaymentSetting,
  getEnabledPaymentMethodsForCompany,
  resolveCompanySetting,
};
