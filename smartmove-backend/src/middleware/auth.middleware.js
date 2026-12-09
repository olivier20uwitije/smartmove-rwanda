import { prisma } from '../config/database.js';
import { getRoleDefinition, normalizeRole } from '../config/roles.js';
import { AppError } from '../utils/response.js';
import { hashToken, verifyAccessToken } from '../utils/generateToken.js';
import { buildAuthUser } from '../services/auth.service.js';

const USER_INCLUDE = {
  roles: { select: { id: true, name: true, description: true } },
  company_staff: {
    include: { companies: { select: { id: true, name: true, registration_number: true } } },
  },
  user_roles: { include: { roles: { select: { id: true, name: true } } } },
};

function getBearerToken(req) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) {
    return null;
  }
  return token.trim();
}

export async function authenticate(req, res, next) {
  try {
    const token = getBearerToken(req);
    if (!token) {
      throw new AppError('Authentication is required', 401);
    }

    const payload = verifyAccessToken(token);
    const tokenHash = hashToken(token);

    const session = await prisma.user_sessions.findFirst({
      where: {
        token_hash: tokenHash,
        revoked_at: null,
        expires_at: { gt: new Date() },
      },
      select: { id: true, user_id: true },
    });

    if (!session) {
      throw new AppError('Your session has expired or has been revoked', 401);
    }

    const user = await prisma.users.findUnique({
      where: { id: BigInt(payload.sub) },
      include: USER_INCLUDE,
    });

    if (!user) {
      throw new AppError('Account not found', 401);
    }

    if (!user.is_active) {
      throw new AppError('This account is not active', 403);
    }

    const canonicalRole = normalizeRole(user.roles?.name);
    const roleDefinition = getRoleDefinition(canonicalRole);

    if (!roleDefinition) {
      throw new AppError('This account role is not authorised for dashboard access', 403);
    }

    const requestedCompanyId = req.get('x-company-id');
    let primaryCompanyId = payload.companyId ? Number(payload.companyId) : null;

    if (requestedCompanyId) {
      primaryCompanyId = Number(requestedCompanyId);
      if (!Number.isFinite(primaryCompanyId) || primaryCompanyId <= 0) {
        throw new AppError('Invalid company selection', 400);
      }
    }

    const authUser = await buildAuthUser(user, { primaryCompanyId });

    if (
      requestedCompanyId &&
      !authUser.companies.some((company) => company.id === primaryCompanyId)
    ) {
      const globalRole = ['SUPER_ADMIN', 'ADMIN', 'SYSTEM_AUDITOR', 'CUSTOMER_SUPPORT'].includes(
        roleDefinition.key,
      );

      if (!globalRole) {
        throw new AppError('You do not have access to the selected company', 403);
      }

      const selectedCompany = await prisma.companies.findUnique({
        where: { id: BigInt(primaryCompanyId) },
        select: { id: true, name: true, registration_number: true },
      });

      if (!selectedCompany) {
        throw new AppError('The selected company was not found', 404);
      }

      authUser.company = {
        id: Number(selectedCompany.id),
        name: selectedCompany.name,
        registrationNumber: selectedCompany.registration_number,
        position: null,
        source: 'global',
      };
      authUser.companies = [...authUser.companies, authUser.company];
    }

    if (roleDefinition.companyScoped && !authUser.company && canonicalRole !== 'DRIVER') {
      throw new AppError(
        'Your account is not linked to a transport company. Contact your administrator.',
        403,
      );
    }

    req.auth = {
      userId: authUser.id,
      roleKey: roleDefinition.key,
      roleDatabaseName: user.roles?.name || null,
      roleDefinition,
      user: authUser,
      permissions: authUser.permissions,
      companyId: authUser.company?.id ?? null,
      company: authUser.company,
      companies: authUser.companies,
      sessionId: Number(session.id),
      tokenHash,
    };

    return next();
  } catch (error) {
    return next(error);
  }
}

export function hasPermission(auth, permission) {
  if (!auth?.permissions) return false;
  if (auth.permissions.includes('*')) return true;
  return auth.permissions.includes(permission);
}

export function requirePermission(...permissions) {
  return function permissionMiddleware(req, res, next) {
    if (!req.auth) {
      return next(new AppError('Authentication is required', 401));
    }

    const allowed = permissions.some((permission) => hasPermission(req.auth, permission));
    if (!allowed) {
      return next(new AppError('You do not have permission to perform this action', 403));
    }

    return next();
  };
}

export function requireRole(...roles) {
  return function roleMiddleware(req, res, next) {
    if (!req.auth) {
      return next(new AppError('Authentication is required', 401));
    }

    if (!roles.includes(req.auth.roleKey)) {
      return next(new AppError('You do not have access to this dashboard', 403));
    }

    return next();
  };
}

export function requireCompanyScope(req, res, next) {
  if (!req.auth?.companyId) {
    return next(
      new AppError('A company context is required for this resource', 403),
    );
  }

  return next();
}

export function isGlobalRole(auth) {
  return ['SUPER_ADMIN', 'ADMIN', 'SYSTEM_AUDITOR', 'CUSTOMER_SUPPORT'].includes(
    auth?.roleKey,
  );
}

export default {
  authenticate,
  requirePermission,
  requireRole,
  requireCompanyScope,
  hasPermission,
  isGlobalRole,
};
