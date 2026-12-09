import crypto from 'node:crypto';
import { env, isProduction } from '../config/env.js';

const PREFIX = 'v1';
const ALGORITHM = 'aes-256-gcm';

let cachedKey = null;

function deriveFallbackKey() {
  return crypto.createHash('sha256').update(`${env.JWT_SECRET}:payment-credentials`).digest();
}

function getKey() {
  if (cachedKey) return cachedKey;

  const configured = String(env.PAYMENT_ENCRYPTION_KEY || '').trim();
  if (!configured) {
    if (isProduction) {
      throw new Error('PAYMENT_ENCRYPTION_KEY is required in production');
    }
    cachedKey = deriveFallbackKey();
    return cachedKey;
  }

  let key = null;
  if (/^[0-9a-f]{64}$/i.test(configured)) {
    key = Buffer.from(configured, 'hex');
  } else {
    try {
      const decoded = Buffer.from(configured, 'base64');
      if (decoded.length === 32) key = decoded;
    } catch {
      key = null;
    }
  }

  if (!key && configured.length >= 32) {
    key = crypto.createHash('sha256').update(configured).digest();
  }

  if (!key) {
    throw new Error('PAYMENT_ENCRYPTION_KEY must be 32 bytes (hex, base64, or a 32+ character secret)');
  }

  cachedKey = key;
  return cachedKey;
}

export function encryptJson(value) {
  const key = getKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const plaintext = JSON.stringify(value ?? {});
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [PREFIX, iv.toString('base64'), tag.toString('base64'), ciphertext.toString('base64')].join(':');
}

export function decryptJson(payload, fallback = {}) {
  if (!payload) return fallback;

  const text = String(payload);
  if (!text.startsWith(`${PREFIX}:`)) {
    try {
      const parsed = JSON.parse(text);
      return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  const [, ivB64, tagB64, dataB64] = text.split(':');
  if (!ivB64 || !tagB64 || !dataB64) return fallback;

  try {
    const key = getKey();
    const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final(),
    ]).toString('utf8');
    const parsed = JSON.parse(plaintext);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function maskSecret(value, visible = 4) {
  const text = value == null ? '' : String(value);
  if (!text) return null;
  if (text.length <= visible) return '*'.repeat(text.length);
  return `${'*'.repeat(Math.min(8, text.length - visible))}${text.slice(-visible)}`;
}

export function safeEqual(left, right) {
  const a = Buffer.from(String(left ?? ''));
  const b = Buffer.from(String(right ?? ''));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value ?? '')).digest('hex');
}

export default { encryptJson, decryptJson, maskSecret, safeEqual, sha256 };
