import crypto from 'node:crypto';

export function generateBookingRef() {
  const stamp = Date.now().toString(36).toUpperCase().slice(-6);
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SMB-${stamp}${rand}`;
}

export default generateBookingRef;
