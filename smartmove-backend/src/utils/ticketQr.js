import crypto from 'node:crypto';
import { env } from '../config/env.js';

function secret() {
  return env.JWT_SECRET || 'smartmove-ticket-secret';
}

export function signTicketPayload(ticketNumber) {
  const payload = String(ticketNumber);
  const sig = crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyTicketPayload(token) {
  const raw = String(token || '').trim();
  const idx = raw.lastIndexOf('.');
  if (idx <= 0) return { ok: false, reason: 'INVALID_FORMAT' };
  const ticketNumber = raw.slice(0, idx);
  const sig = raw.slice(idx + 1);
  const expected = crypto.createHmac('sha256', secret()).update(ticketNumber).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { ok: false, reason: 'INVALID_SIGNATURE' };
  return { ok: true, ticketNumber };
}

export function buildTicketQrValue(ticketNumber) {
  return signTicketPayload(ticketNumber);
}
