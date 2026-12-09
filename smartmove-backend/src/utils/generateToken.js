import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from './response.js';

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function signAccessToken({ userId, role, companyId }) {
  return jwt.sign(
    {
      role,
      companyId: companyId ? String(companyId) : null,
    },
    env.JWT_SECRET,
    {
      subject: String(userId),
      jwtid: crypto.randomUUID(),
      expiresIn: env.JWT_EXPIRES_IN,
      issuer: env.JWT_ISSUER,
      audience: 'smartmove-dashboard',
    },
  );
}

export function verifyAccessToken(token) {
  try {
    return jwt.verify(token, env.JWT_SECRET, {
      issuer: env.JWT_ISSUER,
      audience: 'smartmove-dashboard',
    });
  } catch {
    throw new AppError('Authentication token is invalid or has expired', 401);
  }
}

export function getTokenExpiry(token) {
  const decoded = jwt.decode(token);
  if (!decoded?.exp) {
    return new Date(Date.now() + 8 * 60 * 60 * 1000);
  }
  return new Date(decoded.exp * 1000);
}

export default {
  hashToken,
  signAccessToken,
  verifyAccessToken,
  getTokenExpiry,
};
