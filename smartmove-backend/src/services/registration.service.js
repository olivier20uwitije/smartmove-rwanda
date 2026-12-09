import crypto from 'node:crypto';
import { prisma } from '../config/database.js';
import {
  CANONICAL_ROLES,
  getRoleDefinition,
  normalizeRole,
} from '../config/roles.js';
import { AppError } from '../utils/response.js';
import { hashPassword } from '../utils/password.js';
import { getTokenExpiry, hashToken, signAccessToken } from '../utils/generateToken.js';
import { buildAuthUser } from './auth.service.js';
import { recordAudit, recordSecurityEvent } from './audit.service.js';
import {
  sendStaffInvitationEmail,
  sendPassengerWelcomeEmail,
  sendCompanyApplicationSubmittedEmail,
  sendCompanyApplicationDecisionEmail,
  sendInvitationAcceptedEmail,
} from './notification.service.js';

const USER_INCLUDE = {
  roles: { select: { id: true, name: true, description: true } },
  company_staff: {
    include: { companies: { select: { id: true, name: true, registration_number: true } } },
  },
  user_roles: { include: { roles: { select: { id: true, name: true } } } },
};

export const STAFF_ROLE_KEYS = Object.freeze([
  'COMPANY_MANAGER',
  'BOOKING_AGENT',
  'TICKET_AGENT',
  'DRIVER',
  'CONDUCTOR',
  'FINANCE_OFFICER',
  'CUSTOMER_SUPPORT',
  'SYSTEM_AUDITOR',
]);

const COMPANY_ROLE_KEYS = Object.freeze([
  'COMPANY_MANAGER',
  'BOOKING_AGENT',
  'TICKET_AGENT',
  'DRIVER',
  'CONDUCTOR',
  'FINANCE_OFFICER',
  'CUSTOMER_SUPPORT',
]);

const MANAGER_INVITABLE = Object.freeze([
  'BOOKING_AGENT',
  'TICKET_AGENT',
  'DRIVER',
  'CONDUCTOR',
  'FINANCE_OFFICER',
  'CUSTOMER_SUPPORT',
]);

const INVITATION_TTL_HOURS = 72;
const RESET_TOKEN_TTL_MINUTES = 60;
const OUTSTANDING_INVITATION_STATUSES = Object.freeze([
  'PENDING',
  'EMAIL_SENT',
  'EMAIL_FAILED',
]);
const OUTSTANDING_INVITATION_SET = new Set(OUTSTANDING_INVITATION_STATUSES);

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizeInviteeName(value) {
  return String(value || '').trim() || null;
}

function isOutstandingInvitation(status) {
  return OUTSTANDING_INVITATION_SET.has(String(status || '').toUpperCase());
}

function invitationEmailStatus(emailDelivery) {
  return emailDelivery.sent ? 'EMAIL_SENT' : 'EMAIL_FAILED';
}

function invitationEmailError(emailDelivery) {
  if (emailDelivery.sent) return null;
  return (
    emailDelivery.safeMessage ||
    'The invitation email could not be delivered. Share the invitation link manually.'
  );
}

function invitationRegisterPath(roleName) {
  return roleName === 'ADMIN' ? '/register/administration' : '/register/staff-invitation';
}

function serializeEmailDelivery(emailDelivery) {
  return {
    attempted: Boolean(emailDelivery.attempted),
    sent: Boolean(emailDelivery.sent),
    reason: emailDelivery.reason || null,
    safeMessage:
      emailDelivery.safeMessage ||
      (emailDelivery.sent ? null : 'The invitation email could not be delivered.'),
  };
}

function normalizePhone(value) {
  return String(value || '').trim();
}

function toBigIntId(value, label = 'identifier') {
  try {
    const parsed = BigInt(String(value));
    if (parsed <= 0n) throw new Error('invalid');
    return parsed;
  } catch {
    throw new AppError(`Invalid ${label}`, 400);
  }
}

function numberOrNull(value) {
  return value === null || value === undefined ? null : Number(value);
}

function maskEmail(email) {
  const [name, domain] = String(email || '').split('@');
  if (!name || !domain) return email;
  const visible = name.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(name.length - 2, 1))}@${domain}`;
}

async function findRoleOrThrow(roleName) {
  const canonical = normalizeRole(roleName);
  const role = await prisma.roles.findUnique({ where: { name: canonical } });
  if (!role) {
    throw new AppError('The requested role is not configured on this server', 503);
  }
  return { role, canonical };
}

async function assertAccountAvailable({ email, phone, excludeUserId = null }) {
  const or = [{ email }];
  if (phone) or.push({ phone });

  const existing = await prisma.users.findFirst({
    where: {
      OR: or,
      ...(excludeUserId ? { id: { not: BigInt(excludeUserId) } } : {}),
    },
    select: { id: true, email: true, phone: true },
  });

  if (existing) {
    throw new AppError('An account with this email or phone number already exists', 409);
  }
}

async function issueSessionForUser({ userId, roleKey, companyId = null }) {
  const token = signAccessToken({ userId, role: roleKey, companyId });

  await prisma.user_sessions.create({
    data: {
      user_id: BigInt(userId),
      token_hash: hashToken(token),
      expires_at: getTokenExpiry(token),
    },
  });

  const user = await prisma.users.findUnique({
    where: { id: BigInt(userId) },
    include: USER_INCLUDE,
  });

  const authUser = await buildAuthUser(user, { primaryCompanyId: companyId });
  const roleDefinition = getRoleDefinition(roleKey);

  return {
    token,
    user: authUser,
    redirectTo: roleDefinition?.route || CANONICAL_ROLES.PASSENGER.route,
  };
}

function serializeApplication(application) {
  return {
    id: Number(application.id),
    ownerUserId: Number(application.owner_user_id),
    companyName: application.company_name,
    registrationNumber: application.registration_number,
    companyEmail: application.company_email,
    companyPhone: application.company_phone,
    companyAddress: application.company_address,
    companyDescription: application.company_description,
    supportingInformation: application.supporting_information,
    status: application.status,
    reviewedBy: numberOrNull(application.reviewed_by),
    reviewedAt: application.reviewed_at,
    reviewNotes: application.review_notes,
    approvedCompanyId: numberOrNull(application.approved_company_id),
    createdAt: application.created_at,
    updatedAt: application.updated_at,
  };
}

function serializeInvitation(invitation, { roleName, companyName, invitedByName } = {}) {
  return {
    id: Number(invitation.id),
    companyId: numberOrNull(invitation.company_id),
    companyName: companyName ?? null,
    role: roleName ?? null,
    roleLabel: roleName ? getRoleDefinition(roleName)?.label || roleName : null,
    invitedName: invitation.invited_name || null,
    invitedEmail: invitation.invited_email,
    status: invitation.status,
    expiresAt: invitation.expires_at,
    emailSentAt: invitation.email_sent_at || null,
    emailError: invitation.email_error || null,
    acceptedAt: invitation.accepted_at,
    acceptedUserId: numberOrNull(invitation.accepted_user_id),
    invitedBy: Number(invitation.invited_by),
    invitedByName: invitedByName ?? null,
    createdAt: invitation.created_at,
  };
}

export async function registerPassenger({ fullName, email, phone, password, acceptTerms, req }) {
  const normalizedEmail = normalizeEmail(email);
  const normalizedPhone = normalizePhone(phone);

  await assertAccountAvailable({ email: normalizedEmail, phone: normalizedPhone });

  const { role } = await findRoleOrThrow('PASSENGER');

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.users.create({
      data: {
        role_id: role.id,
        full_name: String(fullName || '').trim(),
        email: normalizedEmail,
        phone: normalizedPhone,
        password_hash: await hashPassword(password),
        is_active: true,
        account_status: 'ACTIVE',
        terms_accepted_at: acceptTerms ? new Date() : null,
      },
    });

    await tx.notifications.create({
      data: {
        user_id: created.id,
        channel: 'IN_APP',
        title: 'Welcome to SmartMove Rwanda',
        message:
          'Your passenger account is ready. You can now search trips, manage bookings and access your digital tickets.',
      },
    });

    return created;
  });

  await recordAudit({
    userId: user.id,
    action: 'AUTH_REGISTER_PASSENGER',
    entityType: 'user',
    entityId: user.id,
    details: { role: 'PASSENGER' },
    req,
  });

  sendPassengerWelcomeEmail({ to: normalizedEmail, fullName: String(fullName || '').trim() }).catch(() => {});

  const session = await issueSessionForUser({
    userId: user.id,
    roleKey: 'PASSENGER',
    companyId: null,
  });

  return { ...session, accountStatus: 'ACTIVE' };
}

export async function registerCompany({
  ownerFullName,
  ownerEmail,
  ownerPhone,
  password,
  companyName,
  registrationNumber,
  companyEmail,
  companyPhone,
  companyAddress,
  companyDescription,
  supportingInformation,
  acceptTerms,
  req,
}) {
  const normalizedEmail = normalizeEmail(ownerEmail);
  const normalizedPhone = normalizePhone(ownerPhone);
  const normalizedCompanyEmail = normalizeEmail(companyEmail);

  await assertAccountAvailable({ email: normalizedEmail, phone: normalizedPhone });

  const existingCompany = await prisma.companies.findUnique({
    where: { registration_number: String(registrationNumber).trim() },
    select: { id: true },
  });
  if (existingCompany) {
    throw new AppError('A company with this registration number is already registered', 409);
  }

  const existingApplication = await prisma.company_registration_applications.findFirst({
    where: {
      status: 'PENDING',
      OR: [
        { registration_number: String(registrationNumber).trim() },
        { company_email: normalizedCompanyEmail },
      ],
    },
    select: { id: true },
  });
  if (existingApplication) {
    throw new AppError(
      'A company application with this registration number or email is already awaiting review',
      409,
    );
  }

  const { role } = await findRoleOrThrow('TRANSPORT_COMPANY_OWNER');

  const { user, application } = await prisma.$transaction(async (tx) => {
    const createdUser = await tx.users.create({
      data: {
        role_id: role.id,
        full_name: String(ownerFullName || '').trim(),
        email: normalizedEmail,
        phone: normalizedPhone,
        password_hash: await hashPassword(password),
        is_active: false,
        account_status: 'PENDING',
        terms_accepted_at: acceptTerms ? new Date() : null,
      },
    });

    const createdApplication = await tx.company_registration_applications.create({
      data: {
        owner_user_id: createdUser.id,
        company_name: String(companyName || '').trim(),
        registration_number: String(registrationNumber || '').trim(),
        company_email: normalizedCompanyEmail,
        company_phone: normalizePhone(companyPhone),
        company_address: String(companyAddress || '').trim(),
        company_description: companyDescription || null,
        supporting_information: supportingInformation || null,
        status: 'PENDING',
      },
    });

    await tx.notifications.create({
      data: {
        user_id: createdUser.id,
        channel: 'IN_APP',
        title: 'Company application received',
        message:
          'Your transport company application is awaiting SmartMove administrator review. You will be notified once a decision is made.',
      },
    });

    return { user: createdUser, application: createdApplication };
  });

  await recordAudit({
    userId: user.id,
    action: 'COMPANY_APPLICATION_SUBMITTED',
    entityType: 'company_application',
    entityId: application.id,
    details: { companyName: application.company_name, registrationNumber: application.registration_number },
    req,
  });

  sendCompanyApplicationSubmittedEmail({
    to: normalizedEmail,
    ownerName: String(ownerFullName || '').trim(),
    companyName: application.company_name,
    registrationNumber: application.registration_number,
  }).catch(() => {});

  return {
    application: serializeApplication(application),
    accountStatus: 'PENDING',
    requiresApproval: true,
  };
}

export async function reviewCompanyApplication({ applicationId, decision, notes, auth, req }) {
  if (!['APPROVED', 'REJECTED'].includes(decision)) {
    throw new AppError('Decision must be APPROVED or REJECTED', 400);
  }

  const id = toBigIntId(applicationId, 'application id');
  const application = await prisma.company_registration_applications.findUnique({
    where: { id },
  });

  if (!application) {
    throw new AppError('Company application not found', 404);
  }

  if (application.status !== 'PENDING') {
    throw new AppError('This application has already been reviewed', 409);
  }

  const reviewerId = BigInt(auth.userId);
  const reviewNotes = notes ? String(notes).trim().slice(0, 500) : null;

  if (decision === 'APPROVED') {
    const duplicate = await prisma.companies.findUnique({
      where: { registration_number: application.registration_number },
      select: { id: true },
    });
    if (duplicate) {
      throw new AppError(
        'A company with this registration number already exists. Reject this application or update the registration number.',
        409,
      );
    }

    await prisma.$transaction(async (tx) => {
      const company = await tx.companies.create({
        data: {
          name: application.company_name,
          registration_number: application.registration_number,
          contact_email: application.company_email,
          contact_phone: application.company_phone,
          address: application.company_address,
          is_verified: true,
          verified_by: reviewerId,
          verified_at: new Date(),
        },
      });

      await tx.company_registration_applications.update({
        where: { id: application.id },
        data: {
          status: 'APPROVED',
          reviewed_by: reviewerId,
          reviewed_at: new Date(),
          review_notes: reviewNotes,
          approved_company_id: company.id,
        },
      });

      await tx.users.update({
        where: { id: application.owner_user_id },
        data: { is_active: true, account_status: 'ACTIVE', updated_at: new Date() },
      });

      await tx.company_staff.upsert({
        where: {
          company_id_user_id: {
            company_id: company.id,
            user_id: application.owner_user_id,
          },
        },
        update: { position: 'Company Owner' },
        create: {
          company_id: company.id,
          user_id: application.owner_user_id,
          position: 'Company Owner',
          hired_at: new Date(),
        },
      });

      await tx.notifications.create({
        data: {
          user_id: application.owner_user_id,
          channel: 'IN_APP',
          title: 'Company application approved',
          message: `Your company ${application.company_name} has been approved. You can now sign in to manage your company.`,
        },
      });
    });

    await recordAudit({
      userId: auth.userId,
      action: 'COMPANY_APPLICATION_APPROVED',
      entityType: 'company_application',
      entityId: application.id,
      details: { companyName: application.company_name },
      req,
    });

    const owner = await prisma.users.findUnique({ where: { id: application.owner_user_id }, select: { email: true, full_name: true } });
    sendCompanyApplicationDecisionEmail({ to: owner?.email, ownerName: owner?.full_name, companyName: application.company_name, approved: true, notes: reviewNotes }).catch(() => {});

    return { status: 'APPROVED' };
  }

  await prisma.$transaction(async (tx) => {
    await tx.company_registration_applications.update({
      where: { id: application.id },
      data: {
        status: 'REJECTED',
        reviewed_by: reviewerId,
        reviewed_at: new Date(),
        review_notes: reviewNotes,
      },
    });

    await tx.users.update({
      where: { id: application.owner_user_id },
      data: { is_active: false, account_status: 'REJECTED', updated_at: new Date() },
    });

    await tx.notifications.create({
      data: {
        user_id: application.owner_user_id,
        channel: 'IN_APP',
        title: 'Company application rejected',
        message: reviewNotes
          ? `Your company application was rejected. Reviewer note: ${reviewNotes}`
          : 'Your company application was rejected. Please contact SmartMove support for details.',
      },
    });
  });

  await recordAudit({
    userId: auth.userId,
    action: 'COMPANY_APPLICATION_REJECTED',
    entityType: 'company_application',
    entityId: application.id,
    details: { companyName: application.company_name },
    req,
  });

  const owner = await prisma.users.findUnique({ where: { id: application.owner_user_id }, select: { email: true, full_name: true } });
  sendCompanyApplicationDecisionEmail({ to: owner?.email, ownerName: owner?.full_name, companyName: application.company_name, approved: false, notes: reviewNotes }).catch(() => {});

  return { status: 'REJECTED' };
}

export async function listCompanyApplications({ auth, query = {} }) {
  if (!['ADMIN', 'SUPER_ADMIN'].includes(auth.roleKey)) {
    throw new AppError('Only platform administrators can review company applications', 403);
  }

  const page = Math.max(Number(query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(query.limit) || 10, 1), 50);
  const status = query.status ? String(query.status).toUpperCase() : null;
  const search = query.search ? String(query.search).trim() : '';

  const where = {
    ...(status ? { status } : {}),
    ...(search
      ? {
          OR: [
            { company_name: { contains: search } },
            { registration_number: { contains: search } },
            { company_email: { contains: search } },
          ],
        }
      : {}),
  };

  const [total, applications] = await Promise.all([
    prisma.company_registration_applications.count({ where }),
    prisma.company_registration_applications.findMany({
      where,
      orderBy: { created_at: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {},
    }),
  ]);

  const ownerIds = [...new Set(applications.map((item) => item.owner_user_id))];
  const owners = ownerIds.length
    ? await prisma.users.findMany({
        where: { id: { in: ownerIds } },
        select: { id: true, full_name: true, email: true, phone: true },
      })
    : [];
  const ownerMap = new Map(owners.map((owner) => [String(owner.id), owner]));

  const items = applications.map((application) => {
    const owner = ownerMap.get(String(application.owner_user_id));
    return {
      ...serializeApplication(application),
      ownerName: owner?.full_name ?? null,
      ownerEmail: owner?.email ?? null,
      ownerPhone: owner?.phone ?? null,
    };
  });

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(Math.ceil(total / limit), 1),
      hasNext: page * limit < total,
      hasPrevious: page > 1,
    },
  };
}

export async function getMyCompanyApplication(auth) {
  const application = await prisma.company_registration_applications.findFirst({
    where: { owner_user_id: BigInt(auth.userId) },
    orderBy: { created_at: 'desc' },
  });

  if (!application) return null;
  return serializeApplication(application);
}

function assertCanInviteRole(inviterRole, targetRole) {
  const canonical = normalizeRole(targetRole);

  if (canonical === 'SUPER_ADMIN') {
    throw new AppError('SUPER_ADMIN accounts cannot be created through invitations', 403);
  }

  if (inviterRole === 'SUPER_ADMIN') {
    if (canonical === 'ADMIN' || STAFF_ROLE_KEYS.includes(canonical)) return canonical;
    throw new AppError('You cannot invite this role', 403);
  }

  if (inviterRole === 'ADMIN') {
    if (STAFF_ROLE_KEYS.includes(canonical)) return canonical;
    throw new AppError('Administrators can only invite staff roles', 403);
  }

  if (inviterRole === 'TRANSPORT_COMPANY_OWNER') {
    if (COMPANY_ROLE_KEYS.includes(canonical)) return canonical;
    throw new AppError('Company owners can only invite company staff roles', 403);
  }

  if (inviterRole === 'COMPANY_MANAGER') {
    if (MANAGER_INVITABLE.includes(canonical)) return canonical;
    throw new AppError('Company managers can only invite operational staff roles', 403);
  }

  throw new AppError('You do not have permission to invite staff', 403);
}

export async function createInvitation({ auth, email, role, companyId, expiresInHours, req }) {
  const targetRole = assertCanInviteRole(auth.roleKey, role);
  const roleDefinition = getRoleDefinition(targetRole);
  const normalizedEmail = normalizeEmail(email);

  const existingUser = await prisma.users.findFirst({
    where: { email: normalizedEmail },
    select: { id: true },
  });
  if (existingUser) {
    throw new AppError('An account with this email address already exists', 409);
  }

  let resolvedCompanyId = null;

  if (roleDefinition.companyScoped) {
    const scopedRoles = ['TRANSPORT_COMPANY_OWNER', 'COMPANY_MANAGER'];
    let candidateCompanyId = companyId;

    if (scopedRoles.includes(auth.roleKey)) {
      candidateCompanyId = auth.companyId;
    }

    if (!candidateCompanyId) {
      throw new AppError('A transport company is required for this staff role', 400);
    }

    const company = await prisma.companies.findUnique({
      where: { id: BigInt(String(candidateCompanyId)) },
      select: { id: true, name: true },
    });
    if (!company) {
      throw new AppError('The selected transport company was not found', 404);
    }
    resolvedCompanyId = company.id;
  }

  const { role: roleRecord } = await findRoleOrThrow(targetRole);

  const pending = await prisma.staff_invitations.findFirst({
    where: {
      invited_email: normalizedEmail,
      role_id: roleRecord.id,
      status: 'PENDING',
      expires_at: { gt: new Date() },
      ...(resolvedCompanyId
        ? { company_id: resolvedCompanyId }
        : { company_id: null }),
    },
    select: { id: true },
  });
  if (pending) {
    throw new AppError('A valid invitation for this email and role already exists', 409);
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const hours = Math.min(Math.max(Number(expiresInHours) || INVITATION_TTL_HOURS, 1), 168);
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);

  const invitation = await prisma.staff_invitations.create({
    data: {
      company_id: resolvedCompanyId,
      role_id: roleRecord.id,
      invited_email: normalizedEmail,
      invited_by: BigInt(auth.userId),
      token_hash: hashToken(rawToken),
      status: 'PENDING',
      expires_at: expiresAt,
    },
  });

  await recordAudit({
    userId: auth.userId,
    action: 'STAFF_INVITATION_CREATED',
    entityType: 'staff_invitation',
    entityId: invitation.id,
    details: { email: normalizedEmail, role: targetRole, companyId: numberOrNull(resolvedCompanyId) },
    req,
  });

  const company = resolvedCompanyId
    ? await prisma.companies.findUnique({
        where: { id: resolvedCompanyId },
        select: { name: true },
      })
    : null;

  const registerPath =
    targetRole === 'ADMIN' ? '/register/administration' : '/register/staff-invitation';

  const emailDelivery = await sendStaffInvitationEmail({
    to: normalizedEmail,
    roleLabel: roleDefinition?.label || targetRole,
    companyName: company?.name,
    invitedByName: auth.user?.fullName,
    registerPath,
    token: rawToken,
    expiresAt,
  });

  return {
    invitation: serializeInvitation(invitation, {
      roleName: targetRole,
      companyName: company?.name,
    }),
    token: rawToken,
    expiresAt,
    registerPath,
    emailSent: emailDelivery.sent,
    emailDelivery: {
      attempted: emailDelivery.attempted,
      sent: emailDelivery.sent,
      reason: emailDelivery.reason || null,
    },
  };
}

export async function createAdminInvitation({ auth, email, expiresInHours, req }) {
  if (auth.roleKey !== 'SUPER_ADMIN') {
    throw new AppError('Only a SUPER_ADMIN can provision administrator accounts', 403);
  }

  return createInvitation({
    auth,
    email,
    role: 'ADMIN',
    companyId: null,
    expiresInHours,
    req,
  });
}

export async function listInvitations({ auth, query = {} }) {
  const page = Math.max(Number(query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(query.limit) || 10, 1), 50);
  const status = query.status ? String(query.status).toUpperCase() : null;

  let where = { ...(status ? { status } : {}) };

  if (['TRANSPORT_COMPANY_OWNER', 'COMPANY_MANAGER'].includes(auth.roleKey)) {
    if (!auth.companyId) {
      throw new AppError('A company context is required to manage invitations', 403);
    }
    where = { ...where, company_id: BigInt(auth.companyId) };
  } else if (!['ADMIN', 'SUPER_ADMIN'].includes(auth.roleKey)) {
    throw new AppError('You do not have permission to manage invitations', 403);
  }

  const [total, invitations] = await Promise.all([
    prisma.staff_invitations.count({ where }),
    prisma.staff_invitations.findMany({
      where,
      orderBy: { created_at: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  const roleIds = [...new Set(invitations.map((item) => item.role_id))];
  const companyIds = [...new Set(invitations.map((item) => item.company_id).filter(Boolean))];
  const inviterIds = [...new Set(invitations.map((item) => item.invited_by))];

  const [roles, companies, inviters] = await Promise.all([
    roleIds.length ? prisma.roles.findMany({ where: { id: { in: roleIds } } }) : [],
    companyIds.length
      ? prisma.companies.findMany({
          where: { id: { in: companyIds } },
          select: { id: true, name: true },
        })
      : [],
    inviterIds.length
      ? prisma.users.findMany({
          where: { id: { in: inviterIds } },
          select: { id: true, full_name: true },
        })
      : [],
  ]);

  const roleMap = new Map(roles.map((item) => [String(item.id), item.name]));
  const companyMap = new Map(companies.map((item) => [String(item.id), item.name]));
  const inviterMap = new Map(inviters.map((item) => [String(item.id), item.full_name]));

  const items = invitations.map((invitation) =>
    serializeInvitation(invitation, {
      roleName: roleMap.get(String(invitation.role_id)),
      companyName: invitation.company_id
        ? companyMap.get(String(invitation.company_id))
        : null,
      invitedByName: inviterMap.get(String(invitation.invited_by)),
    }),
  );

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(Math.ceil(total / limit), 1),
      hasNext: page * limit < total,
      hasPrevious: page > 1,
    },
  };
}

export async function revokeInvitation({ auth, invitationId, req }) {
  const id = toBigIntId(invitationId, 'invitation id');
  const invitation = await prisma.staff_invitations.findUnique({ where: { id } });
  if (!invitation) {
    throw new AppError('Invitation not found', 404);
  }

  if (['TRANSPORT_COMPANY_OWNER', 'COMPANY_MANAGER'].includes(auth.roleKey)) {
    if (!auth.companyId || String(invitation.company_id) !== String(auth.companyId)) {
      throw new AppError('You can only revoke invitations for your own company', 403);
    }
  } else if (!['ADMIN', 'SUPER_ADMIN'].includes(auth.roleKey)) {
    throw new AppError('You do not have permission to revoke invitations', 403);
  }

  if (invitation.status !== 'PENDING') {
    throw new AppError('Only pending invitations can be revoked', 409);
  }

  await prisma.staff_invitations.update({
    where: { id },
    data: { status: 'REVOKED' },
  });

  await recordAudit({
    userId: auth.userId,
    action: 'STAFF_INVITATION_REVOKED',
    entityType: 'staff_invitation',
    entityId: id,
    details: { email: invitation.invited_email },
    req,
  });

  return { revoked: true };
}

async function acceptInvitation({ rawToken, fullName, email, phone, password, acceptTerms, req, expectedRole = null }) {
  const normalizedEmail = normalizeEmail(email);
  const normalizedPhone = normalizePhone(phone);

  const invitation = await prisma.staff_invitations.findUnique({
    where: { token_hash: hashToken(rawToken) },
  });

  if (!invitation) {
    throw new AppError('This invitation link is invalid', 400);
  }

  if (invitation.status === 'ACCEPTED') {
    throw new AppError('This invitation has already been used', 409);
  }

  if (invitation.status === 'REVOKED') {
    throw new AppError('This invitation has been revoked', 400);
  }

  if (invitation.expires_at.getTime() <= Date.now()) {
    if (invitation.status === 'PENDING') {
      await prisma.staff_invitations.update({
        where: { id: invitation.id },
        data: { status: 'EXPIRED' },
      });
    }
    throw new AppError('This invitation has expired', 400);
  }

  if (invitation.status !== 'PENDING') {
    throw new AppError('This invitation is no longer valid', 400);
  }

  if (normalizeEmail(invitation.invited_email) !== normalizedEmail) {
    throw new AppError('This invitation was issued to a different email address', 403);
  }

  const role = await prisma.roles.findUnique({ where: { id: invitation.role_id } });
  if (!role) {
    throw new AppError('The invited role is not configured on this server', 503);
  }

  const canonical = normalizeRole(role.name);
  if (expectedRole && canonical !== expectedRole) {
    throw new AppError('This invitation cannot be used for this registration process', 403);
  }

  if (!STAFF_ROLE_KEYS.includes(canonical) && canonical !== 'ADMIN') {
    throw new AppError('This invitation is not valid for staff registration', 403);
  }

  await assertAccountAvailable({ email: normalizedEmail, phone: normalizedPhone });

  const { user } = await prisma.$transaction(async (tx) => {
    const createdUser = await tx.users.create({
      data: {
        role_id: role.id,
        full_name: String(fullName || '').trim(),
        email: normalizedEmail,
        phone: normalizedPhone,
        password_hash: await hashPassword(password),
        is_active: true,
        account_status: 'ACTIVE',
        terms_accepted_at: acceptTerms ? new Date() : null,
      },
    });

    if (invitation.company_id) {
      const company = await tx.companies.findUnique({
        where: { id: invitation.company_id },
        select: { id: true },
      });
      if (!company) {
        throw new AppError('The associated transport company no longer exists', 409);
      }

      await tx.company_staff.create({
        data: {
          company_id: invitation.company_id,
          user_id: createdUser.id,
          position: getRoleDefinition(canonical)?.label || 'Staff',
          hired_at: new Date(),
        },
      });
    }

    await tx.staff_invitations.update({
      where: { id: invitation.id },
      data: {
        status: 'ACCEPTED',
        accepted_at: new Date(),
        accepted_user_id: createdUser.id,
      },
    });

    await tx.notifications.create({
      data: {
        user_id: createdUser.id,
        channel: 'IN_APP',
        title: 'Welcome to your SmartMove workspace',
        message: `Your ${getRoleDefinition(canonical)?.label || canonical} account is ready.`,
      },
    });

    return { user: createdUser };
  });

  await recordAudit({
    userId: user.id,
    action: 'STAFF_INVITATION_ACCEPTED',
    entityType: 'staff_invitation',
    entityId: invitation.id,
    details: { role: canonical, companyId: numberOrNull(invitation.company_id) },
    req,
  });

  const session = await issueSessionForUser({
    userId: user.id,
    roleKey: canonical,
    companyId: numberOrNull(invitation.company_id),
  });

  return { ...session, accountStatus: 'ACTIVE' };
}

export async function registerStaff({ invitationToken, fullName, email, phone, password, acceptTerms, req }) {
  return acceptInvitation({
    rawToken: invitationToken,
    fullName,
    email,
    phone,
    password,
    acceptTerms,
    req,
    expectedRole: null,
  });
}

export async function registerAdmin({ invitationToken, fullName, email, phone, password, acceptTerms, req }) {
  return acceptInvitation({
    rawToken: invitationToken,
    fullName,
    email,
    phone,
    password,
    acceptTerms,
    req,
    expectedRole: 'ADMIN',
  });
}

export async function verifyInvitationToken(rawToken) {
  if (!rawToken || String(rawToken).length < 32) {
    throw new AppError('A valid invitation token is required', 400);
  }

  const invitation = await prisma.staff_invitations.findUnique({
    where: { token_hash: hashToken(rawToken) },
  });

  if (!invitation || invitation.status !== 'PENDING' || invitation.expires_at.getTime() <= Date.now()) {
    throw new AppError('This invitation is invalid, expired or has already been used', 400);
  }

  const [role, company] = await Promise.all([
    prisma.roles.findUnique({ where: { id: invitation.role_id }, select: { name: true } }),
    invitation.company_id
      ? prisma.companies.findUnique({
          where: { id: invitation.company_id },
          select: { name: true },
        })
      : null,
  ]);

  const canonical = normalizeRole(role?.name);
  const roleDefinition = getRoleDefinition(canonical);

  return {
    valid: true,
    invitedEmail: maskEmail(invitation.invited_email),
    emailDomain: String(invitation.invited_email).split('@')[1] || null,
    role: canonical,
    roleLabel: roleDefinition?.label || canonical,
    companyName: company?.name || null,
    expiresAt: invitation.expires_at,
    administration: canonical === 'ADMIN',
  };
}

export async function forgotPassword({ identifier, req }) {
  const normalizedIdentifier = String(identifier || '').trim();
  const user = await prisma.users.findFirst({
    where: {
      OR: [
        { email: normalizedIdentifier.toLowerCase() },
        { phone: normalizedIdentifier },
      ],
    },
    select: { id: true, email: true, is_active: true, account_status: true },
  });

  const genericMessage =
    'If an active account matches those details, a password reset link has been generated.';

  if (!user || !user.is_active || user.account_status !== 'ACTIVE') {
    return { message: genericMessage, resetToken: null };
  }

  await prisma.password_reset_tokens.updateMany({
    where: { user_id: user.id, used_at: null },
    data: { used_at: new Date() },
  });

  const rawToken = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60 * 1000);

  await prisma.password_reset_tokens.create({
    data: {
      user_id: user.id,
      token_hash: hashToken(rawToken),
      expires_at: expiresAt,
    },
  });

  await recordAudit({
    userId: user.id,
    action: 'PASSWORD_RESET_REQUESTED',
    entityType: 'user',
    entityId: user.id,
    details: { identifier: normalizedIdentifier.slice(0, 190) },
    req,
  });

  const isDevelopment = process.env.NODE_ENV !== 'production';

  return {
    message: genericMessage,
    expiresAt,
    // Local development has no email provider wired up; expose the token so the
    // reset flow can be completed. Never returned in production.
    resetToken: isDevelopment ? rawToken : null,
    resetPath: isDevelopment ? `/reset-password?token=${rawToken}` : null,
  };
}

export async function resetPassword({ token, password, req }) {
  const tokenHash = hashToken(String(token));
  const record = await prisma.password_reset_tokens.findUnique({
    where: { token_hash: tokenHash },
    include: { users: { select: { id: true, email: true, is_active: true, account_status: true } } },
  });

  if (!record || record.used_at) {
    throw new AppError('This password reset link is invalid or has already been used', 400);
  }

  if (record.expires_at.getTime() <= Date.now()) {
    throw new AppError('This password reset link has expired', 400);
  }

  if (!record.users || !record.users.is_active || record.users.account_status !== 'ACTIVE') {
    throw new AppError('This account is not eligible for a password reset', 403);
  }

  await prisma.$transaction(async (tx) => {
    await tx.users.update({
      where: { id: record.user_id },
      data: { password_hash: await hashPassword(password), updated_at: new Date() },
    });

    await tx.password_reset_tokens.update({
      where: { id: record.id },
      data: { used_at: new Date() },
    });

    await tx.user_sessions.updateMany({
      where: { user_id: record.user_id, revoked_at: null },
      data: { revoked_at: new Date() },
    });
  });

  await recordAudit({
    userId: record.user_id,
    action: 'PASSWORD_RESET_COMPLETED',
    entityType: 'user',
    entityId: record.user_id,
    details: null,
    req,
  });

  await recordSecurityEvent({
    userId: record.user_id,
    eventType: 'PASSWORD_RESET',
    severity: 'MEDIUM',
    details: { ipAddress: req?.ip || null },
  });

  return { reset: true };
}

export default {
  STAFF_ROLE_KEYS,
  registerPassenger,
  registerCompany,
  reviewCompanyApplication,
  listCompanyApplications,
  getMyCompanyApplication,
  createInvitation,
  createAdminInvitation,
  listInvitations,
  revokeInvitation,
  registerStaff,
  registerAdmin,
  verifyInvitationToken,
  forgotPassword,
  resetPassword,
};


