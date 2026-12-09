import { prisma } from '../config/database.js';
import {
  CANONICAL_ROLES,
  buildNavigation,
  buildQuickActions,
  getRoleDefinition,
  normalizeRole,
} from '../config/roles.js';
import { AppError } from '../utils/response.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import {
  getTokenExpiry,
  hashToken,
  signAccessToken,
} from '../utils/generateToken.js';
import { recordAudit, recordSecurityEvent } from './audit.service.js';

const USER_INCLUDE = {
  roles: { select: { id: true, name: true, description: true } },
  company_staff: {
    include: { companies: { select: { id: true, name: true, registration_number: true } } },
  },
  user_roles: { include: { roles: { select: { id: true, name: true } } } },
};

function toNumber(value) {
  return value === null || value === undefined ? null : Number(value);
}

function collectCompanies(user, canonicalRole) {
  const companies = new Map();

  for (const staff of user.company_staff || []) {
    if (staff.companies) {
      companies.set(String(staff.companies.id), {
        id: toNumber(staff.companies.id),
        name: staff.companies.name,
        registrationNumber: staff.companies.registration_number,
        position: staff.position,
        source: 'staff',
      });
    }
  }

  for (const assignment of user.user_roles || []) {
    if (!assignment.company_id) continue;
    const assignedRole = normalizeRole(assignment.roles?.name);
    if (assignedRole !== canonicalRole && canonicalRole !== 'SUPER_ADMIN') continue;

    const key = String(assignment.company_id);
    if (!companies.has(key)) {
      companies.set(key, {
        id: toNumber(assignment.company_id),
        name: null,
        registrationNumber: null,
        position: null,
        source: 'role',
      });
    }
  }

  return [...companies.values()];
}

async function getEffectivePermissions(user, roleDefinition) {
  if (roleDefinition.key === 'SUPER_ADMIN') {
    return ['*'];
  }

  const dbPermissions = await prisma.role_permissions.findMany({
    where: { role_id: user.role_id },
    select: { permissions: { select: { permission_key: true } } },
  });

  return [
    ...new Set([
      ...roleDefinition.permissions,
      ...dbPermissions.map((item) => item.permissions.permission_key).filter(Boolean),
    ]),
  ];
}

export async function buildAuthUser(user, { primaryCompanyId = null } = {}) {
  const canonicalRole = normalizeRole(user.roles?.name);
  const roleDefinition = getRoleDefinition(canonicalRole);

  if (!roleDefinition) {
    throw new AppError('This account has an unsupported role', 403);
  }

  const permissions = await getEffectivePermissions(user, roleDefinition);
  const companies = collectCompanies(user, canonicalRole);
  const preferredCompanyId =
    primaryCompanyId ?? (companies.length > 0 ? companies[0].id : null);
  const company = companies.find((item) => item.id === preferredCompanyId) || null;

  return {
    id: toNumber(user.id),
    fullName: user.full_name,
    email: user.email,
    phone: user.phone,
    isActive: user.is_active,
    accountStatus: user.account_status || 'ACTIVE',
    emailVerifiedAt: user.email_verified_at,
    createdAt: user.created_at,
    lastLoginAt: user.last_login_at || null,
    role: {
      key: roleDefinition.key,
      name: canonicalRole,
      databaseName: user.roles?.name || null,
      label: roleDefinition.label,
      shortLabel: roleDefinition.shortLabel,
      description: roleDefinition.description,
      readOnly: roleDefinition.readOnly,
      companyScoped: roleDefinition.companyScoped,
      dashboardRoute: roleDefinition.route,
    },
    permissions,
    companies,
    company,
    navigation: buildNavigation(roleDefinition.key),
    quickActions: buildQuickActions(roleDefinition.key),
  };
}

export async function login({ identifier, password, req }) {
  const normalizedIdentifier = String(identifier || '').trim();
  const ipAddress = req?.ip || null;

  if (!normalizedIdentifier || !password) {
    throw new AppError('Email or phone number and password are required', 400);
  }

  const user = await prisma.users.findFirst({
    where: {
      OR: [
        { email: normalizedIdentifier.toLowerCase() },
        { phone: normalizedIdentifier },
      ],
    },
    include: USER_INCLUDE,
  });

  const passwordMatches = user ? await verifyPassword(password, user.password_hash) : false;

  await prisma.login_attempts.create({
    data: {
      user_id: user?.id ?? null,
      identifier: normalizedIdentifier.slice(0, 190),
      ip_address: ipAddress,
      succeeded: passwordMatches && user?.is_active === true,
    },
  });

  if (!user || !passwordMatches) {
    await recordSecurityEvent({
      userId: user?.id ?? null,
      eventType: 'LOGIN_FAILED',
      severity: 'MEDIUM',
      details: { identifier: normalizedIdentifier.slice(0, 190), ipAddress },
    });

    throw new AppError('Invalid email/phone or password', 401);
  }

  const accountStatus = user.account_status || 'ACTIVE';

  if (accountStatus === 'PENDING') {
    await recordSecurityEvent({
      userId: user.id,
      eventType: 'LOGIN_PENDING_ACCOUNT',
      severity: 'LOW',
      details: { ipAddress },
    });
    throw new AppError(
      'Your account is awaiting administrator approval. You will be able to sign in once approved.',
      403,
    );
  }

  if (accountStatus === 'REJECTED') {
    await recordSecurityEvent({
      userId: user.id,
      eventType: 'LOGIN_REJECTED_ACCOUNT',
      severity: 'MEDIUM',
      details: { ipAddress },
    });
    throw new AppError(
      'Your registration application was not approved. Please contact SmartMove support.',
      403,
    );
  }

  if (accountStatus === 'SUSPENDED') {
    await recordSecurityEvent({
      userId: user.id,
      eventType: 'LOGIN_SUSPENDED_ACCOUNT',
      severity: 'MEDIUM',
      details: { ipAddress },
    });
    throw new AppError('This account has been suspended. Contact SmartMove support.', 403);
  }

  if (!user.is_active) {
    await recordSecurityEvent({
      userId: user.id,
      eventType: 'LOGIN_INACTIVE_ACCOUNT',
      severity: 'MEDIUM',
      details: { ipAddress },
    });
    throw new AppError('This account is not active. Contact SmartMove support.', 403);
  }

  const roleDefinition = getRoleDefinition(user.roles?.name);
  if (!roleDefinition) {
    throw new AppError('This account role is not authorised for dashboard access', 403);
  }

  const companies = collectCompanies(user, roleDefinition.key);
  const companyId = companies.length > 0 ? companies[0].id : null;
  const token = signAccessToken({
    userId: user.id,
    role: roleDefinition.key,
    companyId,
  });

  await prisma.user_sessions.create({
    data: {
      user_id: user.id,
      token_hash: hashToken(token),
      expires_at: getTokenExpiry(token),
    },
  });

  const lastLoginAt = new Date();
  await prisma.users.update({
    where: { id: user.id },
    data: { last_login_at: lastLoginAt },
  });
  user.last_login_at = lastLoginAt;

  const authUser = await buildAuthUser(user, { primaryCompanyId: companyId });

  await recordAudit({
    userId: user.id,
    action: 'AUTH_LOGIN',
    entityType: 'user',
    entityId: user.id,
    details: { role: roleDefinition.key, companyId },
    req,
  });

  return {
    token,
    user: authUser,
    redirectTo: roleDefinition.route,
  };
}

export async function register({ fullName, email, phone, password, acceptTerms = false, req }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const normalizedPhone = String(phone || '').trim();

  const passengerRole = await prisma.roles.findFirst({
    where: { name: 'PASSENGER' },
  });

  if (!passengerRole) {
    throw new AppError('Passenger registration is not configured on this server', 503);
  }

  const existing = await prisma.users.findFirst({
    where: {
      OR: [{ email: normalizedEmail }, { phone: normalizedPhone }],
    },
    select: { id: true, email: true, phone: true },
  });

  if (existing) {
    throw new AppError('An account with this email or phone number already exists', 409);
  }

  const user = await prisma.users.create({
    data: {
      role_id: passengerRole.id,
      full_name: String(fullName || '').trim(),
      email: normalizedEmail,
      phone: normalizedPhone,
      password_hash: await hashPassword(password),
      is_active: true,
      account_status: 'ACTIVE',
      terms_accepted_at: acceptTerms ? new Date() : null,
    },
    include: USER_INCLUDE,
  });

  const token = signAccessToken({
    userId: user.id,
    role: 'PASSENGER',
    companyId: null,
  });

  await prisma.user_sessions.create({
    data: {
      user_id: user.id,
      token_hash: hashToken(token),
      expires_at: getTokenExpiry(token),
    },
  });

  await prisma.notifications.create({
    data: {
      user_id: user.id,
      channel: 'IN_APP',
      title: 'Welcome to SmartMove Rwanda',
      message:
        'Your passenger account is ready. You can now search trips, manage bookings and access your digital tickets.',
    },
  });

  await recordAudit({
    userId: user.id,
    action: 'AUTH_REGISTER',
    entityType: 'user',
    entityId: user.id,
    details: { role: 'PASSENGER' },
    req,
  });

  const authUser = await buildAuthUser(user);

  return {
    token,
    user: authUser,
    redirectTo: CANONICAL_ROLES.PASSENGER.route,
  };
}

export async function logout({ userId, sessionId, req }) {
  if (sessionId) {
    await prisma.user_sessions.updateMany({
      where: { id: BigInt(sessionId), user_id: BigInt(userId), revoked_at: null },
      data: { revoked_at: new Date() },
    });
  }

  await recordAudit({
    userId,
    action: 'AUTH_LOGOUT',
    entityType: 'user',
    entityId: userId,
    details: null,
    req,
  });

  return { loggedOut: true };
}

export async function changePassword({ userId, currentPassword, newPassword, req }) {
  const user = await prisma.users.findUnique({ where: { id: BigInt(userId) } });
  if (!user) throw new AppError('Account not found', 404);

  const matches = await verifyPassword(currentPassword, user.password_hash);
  if (!matches) throw new AppError('Current password is incorrect', 400);

  await prisma.users.update({
    where: { id: user.id },
    data: { password_hash: await hashPassword(newPassword), updated_at: new Date() },
  });

  await prisma.user_sessions.updateMany({
    where: { user_id: user.id, revoked_at: null },
    data: { revoked_at: new Date() },
  });

  await recordAudit({
    userId,
    action: 'AUTH_PASSWORD_CHANGED',
    entityType: 'user',
    entityId: userId,
    req,
  });

  return { changed: true };
}

export default {
  buildAuthUser,
  login,
  register,
  logout,
  changePassword,
};
