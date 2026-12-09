export const ROLE_SEGMENTS = {
  SUPER_ADMIN: 'super-admin',
  ADMIN: 'admin',
  TRANSPORT_COMPANY_OWNER: 'company-owner',
  COMPANY_MANAGER: 'company-manager',
  BOOKING_AGENT: 'booking-agent',
  TICKET_AGENT: 'ticket-agent',
  DRIVER: 'driver',
  CONDUCTOR: 'conductor',
  PASSENGER: 'passenger',
  FINANCE_OFFICER: 'finance',
  CUSTOMER_SUPPORT: 'support',
  SYSTEM_AUDITOR: 'auditor',
};

export function getRoleSegment(roleKey) {
  return ROLE_SEGMENTS[roleKey] || null;
}

export function getRoleDashboardPath(roleKey) {
  const segment = getRoleSegment(roleKey);
  return segment ? `/dashboard/${segment}` : '/login';
}

export function getRoleKeyFromSegment(segment) {
  return Object.entries(ROLE_SEGMENTS).find(([, value]) => value === segment)?.[0] || null;
}

export default {
  ROLE_SEGMENTS,
  getRoleSegment,
  getRoleDashboardPath,
  getRoleKeyFromSegment,
};
