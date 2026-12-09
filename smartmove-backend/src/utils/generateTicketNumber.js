import crypto from 'node:crypto';

export function generateTicketNumber() {
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `SMT-${stamp}-${rand}`;
}

export function generateTicketToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashTicketToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export default generateTicketNumber;
