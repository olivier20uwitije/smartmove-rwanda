import process from 'node:process';

const API_URL = process.env.API_URL || 'http://localhost:5000/api';
const PASSWORD = process.env.DEMO_PASSWORD || 'SmartMove@2026';

const ACCOUNTS = [
  ['superadmin@smartmove.test', 'SUPER_ADMIN'],
  ['admin@smartmove.test', 'ADMIN'],
  ['owner@smartmove.test', 'TRANSPORT_COMPANY_OWNER'],
  ['manager@smartmove.test', 'COMPANY_MANAGER'],
  ['booking@smartmove.test', 'BOOKING_AGENT'],
  ['inspector@example.test', 'TICKET_AGENT'],
  ['driver@example.test', 'DRIVER'],
  ['conductor@smartmove.test', 'CONDUCTOR'],
  ['passenger@example.test', 'PASSENGER'],
  ['finance@smartmove.test', 'FINANCE_OFFICER'],
  ['support@smartmove.test', 'CUSTOMER_SUPPORT'],
  ['auditor@smartmove.test', 'SYSTEM_AUDITOR'],
];

let failures = 0;

function check(condition, message) {
  if (condition) {
    console.log(`PASS ${message}`);
    return;
  }
  failures += 1;
  console.error(`FAIL ${message}`);
}

async function request(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, options);
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  return { response, payload };
}

async function login(identifier) {
  const { response, payload } = await request('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password: PASSWORD }),
  });
  check(response.ok && payload?.success, `${identifier} can sign in`);
  return payload?.data || null;
}

async function checkRole(identifier, roleKey) {
  const session = await login(identifier);
  if (!session) return null;

  check(session.user?.role?.key === roleKey, `${identifier} resolves role ${roleKey}`);
  check(
    session.user?.role?.dashboardRoute?.includes(roleKey.toLowerCase().replaceAll('_', '-')) ||
      Boolean(session.user?.role?.dashboardRoute),
    `${identifier} has a dashboard route`,
  );

  const headers = { Authorization: `Bearer ${session.token}` };
  const summary = await request('/dashboard/summary', { headers });
  check(summary.response.ok && summary.payload?.success, `${roleKey} summary loads`);

  const resources = [
    ...new Set(
      (session.user?.navigation || [])
        .map((item) => item.resource)
        .filter(Boolean),
    ),
  ];

  for (const resource of resources) {
    const result = await request(`/dashboard/resources/${resource}`, { headers });
    check(result.response.ok && result.payload?.success, `${roleKey} resource ${resource} loads`);
  }

  return { session, headers };
}

for (const [identifier, roleKey] of ACCOUNTS) {
  await checkRole(identifier, roleKey);
}

const manager = await login('manager@smartmove.test');
if (manager) {
  const result = await request('/dashboard/resources/audit-logs', {
    headers: { Authorization: `Bearer ${manager.token}` },
  });
  check(result.response.status === 403, 'Company manager cannot read audit logs');
}

const passenger = await login('passenger@example.test');
if (passenger) {
  const result = await request('/dashboard/resources/users', {
    headers: { Authorization: `Bearer ${passenger.token}` },
  });
  check(result.response.status === 403, 'Passenger cannot read users');
}

if (failures > 0) {
  console.error(`\n${failures} RBAC verification check(s) failed.`);
  process.exit(1);
}

console.log('\nAll RBAC verification checks passed.');
