import { AppError } from '../utils/response.js';

const stores = {
  login: new Map(),
  registration: new Map(),
  passwordReset: new Map(),
};

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 20;
const REGISTRATION_WINDOW_MS = 60 * 60 * 1000;
const REGISTRATION_MAX_ATTEMPTS = 10;
const RESET_WINDOW_MS = 15 * 60 * 1000;
const RESET_MAX_ATTEMPTS = 10;

function cleanup(store, now) {
  for (const [key, record] of store.entries()) {
    if (record.resetAt <= now) {
      store.delete(key);
    }
  }
}

function applyLimit({ store, key, windowMs, max, message }) {
  const now = Date.now();
  const record = store.get(key);

  if (!record || record.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    if (store.size % 50 === 0) cleanup(store, now);
    return null;
  }

  record.count += 1;

  if (record.count > max) {
    return new AppError(message, 429);
  }

  return null;
}

export function loginRateLimit(req, res, next) {
  const key = `${req.ip || 'unknown'}:${String(req.body?.identifier || '').slice(0, 100)}`;
  const error = applyLimit({
    store: stores.login,
    key,
    windowMs: LOGIN_WINDOW_MS,
    max: LOGIN_MAX_ATTEMPTS,
    message: 'Too many login attempts. Please wait before trying again.',
  });

  return error ? next(error) : next();
}

export function registrationRateLimit(req, res, next) {
  const key = `${req.ip || 'unknown'}:${String(req.body?.email || req.body?.ownerEmail || '')
    .toLowerCase()
    .slice(0, 100)}`;
  const error = applyLimit({
    store: stores.registration,
    key,
    windowMs: REGISTRATION_WINDOW_MS,
    max: REGISTRATION_MAX_ATTEMPTS,
    message: 'Too many registration attempts. Please wait before trying again.',
  });

  return error ? next(error) : next();
}

export function passwordResetRateLimit(req, res, next) {
  const key = `${req.ip || 'unknown'}:${String(req.body?.identifier || '').slice(0, 100)}`;
  const error = applyLimit({
    store: stores.passwordReset,
    key,
    windowMs: RESET_WINDOW_MS,
    max: RESET_MAX_ATTEMPTS,
    message: 'Too many password reset attempts. Please wait before trying again.',
  });

  return error ? next(error) : next();
}

export function resetLoginRateLimit(req) {
  const key = `${req.ip || 'unknown'}:${String(req.body?.identifier || '').slice(0, 100)}`;
  stores.login.delete(key);
}

export default {
  loginRateLimit,
  registrationRateLimit,
  passwordResetRateLimit,
  resetLoginRateLimit,
};
