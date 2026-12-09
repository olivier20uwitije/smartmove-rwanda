import { prisma } from '../config/database.js';
import { AppError } from '../utils/response.js';
import { recordAudit } from './audit.service.js';
import { removeUploadedFileByUrl } from '../middleware/upload.middleware.js';

const GLOBAL_ROLES = ['SUPER_ADMIN', 'ADMIN'];
const COMPANY_ROLES = ['TRANSPORT_COMPANY_OWNER', 'COMPANY_MANAGER'];

const BUS_INCLUDE = {
  companies: {
    select: {
      id: true,
      name: true,
      registration_number: true,
      is_verified: true,
    },
  },
  _count: { select: { schedules: true, seats: true } },
};

function number(value) {
  if (value === null || value === undefined) return null;
  return Number(value);
}

function parseBusId(value) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new AppError('Enter a valid bus identifier', 400);
  }
  return BigInt(parsed);
}

function toJson(value) {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function busResponse(bus) {
  return {
    id: number(bus.id),
    companyId: number(bus.company_id),
    company: bus.companies?.name ?? null,
    companyRegistrationNumber: bus.companies?.registration_number ?? null,
    companyVerified: Boolean(bus.companies?.is_verified),
    plateNumber: bus.plate_number,
    manufacturer: bus.manufacturer,
    model: bus.model,
    busType: bus.bus_type,
    manufacturingYear: bus.manufacturing_year,
    description: bus.description,
    photoUrl: bus.photo_url,
    documentUrl: bus.document_url,
    capacity: bus.capacity,
    amenities: toJson(bus.amenities),
    isActive: bus.is_active,
    isVerified: bus.is_verified,
    verificationStatus: bus.verification_status,
    verificationNotes: bus.verification_notes,
    verifiedBy: number(bus.verified_by),
    verifiedAt: bus.verified_at,
    operationalStatus: bus.operational_status,
    schedules: bus._count?.schedules ?? 0,
    seats: bus._count?.seats ?? 0,
    createdAt: bus.created_at,
    updatedAt: bus.updated_at,
  };
}

function assertCompanyRole(auth) {
  if (!COMPANY_ROLES.includes(auth.roleKey)) {
    throw new AppError('A company context is required for this fleet action', 403);
  }

  if (!auth.companyId) {
    throw new AppError('Your account is not linked to a transport company', 403);
  }
}

function assertBusAccess(auth, bus) {
  if (GLOBAL_ROLES.includes(auth.roleKey)) return;

  assertCompanyRole(auth);
  if (number(bus.company_id) !== auth.companyId) {
    throw new AppError('You do not have access to this bus', 403);
  }
}

async function findBus(auth, busId) {
  const id = parseBusId(busId);
  const bus = await prisma.buses.findUnique({ where: { id }, include: BUS_INCLUDE });

  if (!bus) throw new AppError('Bus not found', 404);

  assertBusAccess(auth, bus);
  return bus;
}

async function resolveCreateCompanyId(auth, requestedCompanyId) {
  if (COMPANY_ROLES.includes(auth.roleKey)) {
    assertCompanyRole(auth);
    if (requestedCompanyId && Number(requestedCompanyId) !== auth.companyId) {
      throw new AppError('You can only register buses for your own company', 403);
    }
    return BigInt(auth.companyId);
  }

  if (GLOBAL_ROLES.includes(auth.roleKey)) {
    if (!requestedCompanyId) {
      throw new AppError('Select the company that will own this bus', 400);
    }

    const company = await prisma.companies.findUnique({
      where: { id: BigInt(requestedCompanyId) },
      select: { id: true },
    });
    if (!company) throw new AppError('The selected company was not found', 404);
    return company.id;
  }

  throw new AppError('You do not have permission to register buses', 403);
}

function buildBusData(payload) {
  const data = {};

  if (payload.plateNumber !== undefined) data.plate_number = payload.plateNumber;
  if (payload.manufacturer !== undefined) data.manufacturer = payload.manufacturer ?? null;
  if (payload.model !== undefined) data.model = payload.model ?? null;
  if (payload.busType !== undefined) data.bus_type = payload.busType ?? null;
  if (payload.manufacturingYear !== undefined) {
    data.manufacturing_year = payload.manufacturingYear ?? null;
  }
  if (payload.description !== undefined) data.description = payload.description ?? null;
  if (payload.capacity !== undefined) data.capacity = payload.capacity;

  if (payload.operationalStatus !== undefined) {
    data.operational_status = payload.operationalStatus;
    data.is_active = payload.operationalStatus === 'ACTIVE';
  }

  return data;
}

async function ensureUniquePlate(plateNumber, excludeId = null) {
  if (!plateNumber) return;

  const existing = await prisma.buses.findFirst({
    where: {
      plate_number: plateNumber,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });

  if (existing) {
    throw new AppError('A bus with this plate number is already registered', 409);
  }
}

export async function getBus(auth, busId) {
  const bus = await findBus(auth, busId);
  return busResponse(bus);
}

export async function createBus(auth, payload, req, files = {}) {
  const companyId = await resolveCreateCompanyId(auth, payload.companyId);
  await ensureUniquePlate(payload.plateNumber);

  const operationalStatus = payload.operationalStatus ?? 'ACTIVE';
  const data = {
    ...buildBusData({ ...payload, operationalStatus }),
    company_id: companyId,
    photo_url: files.photoUrl ?? null,
    document_url: files.documentUrl ?? null,
    verification_status: 'PENDING',
    is_verified: false,
  };

  const bus = await prisma.buses.create({ data, include: BUS_INCLUDE });

  await recordAudit({
    userId: auth.userId,
    action: 'fleet.bus.create',
    entityType: 'bus',
    entityId: bus.id,
    details: {
      plateNumber: bus.plate_number,
      companyId: number(companyId),
      operationalStatus: bus.operational_status,
    },
    req,
  });

  return busResponse(bus);
}

export async function updateBus(auth, busId, payload, req, files = {}) {
  const existing = await findBus(auth, busId);

  if (payload.plateNumber && payload.plateNumber !== existing.plate_number) {
    await ensureUniquePlate(payload.plateNumber, existing.id);
  }

  const data = {
    ...buildBusData(payload),
    updated_at: new Date(),
  };

  if (files.photoUrl) data.photo_url = files.photoUrl;
  if (files.documentUrl) data.document_url = files.documentUrl;
  if (payload.removePhoto && !files.photoUrl) data.photo_url = null;
  if (payload.removeDocument && !files.documentUrl) data.document_url = null;

  const bus = await prisma.buses.update({
    where: { id: existing.id },
    data,
    include: BUS_INCLUDE,
  });

  if (existing.photo_url && existing.photo_url !== bus.photo_url) {
    await removeUploadedFileByUrl(existing.photo_url);
  }
  if (existing.document_url && existing.document_url !== bus.document_url) {
    await removeUploadedFileByUrl(existing.document_url);
  }

  await recordAudit({
    userId: auth.userId,
    action: 'fleet.bus.update',
    entityType: 'bus',
    entityId: bus.id,
    details: {
      plateNumber: bus.plate_number,
      fields: Object.keys(data).filter((key) => key !== 'updated_at'),
    },
    req,
  });

  return busResponse(bus);
}

export async function updateBusStatus(auth, busId, status, req) {
  const existing = await findBus(auth, busId);
  const bus = await prisma.buses.update({
    where: { id: existing.id },
    data: {
      operational_status: status,
      is_active: status === 'ACTIVE',
      updated_at: new Date(),
    },
    include: BUS_INCLUDE,
  });

  await recordAudit({
    userId: auth.userId,
    action: 'fleet.bus.status',
    entityType: 'bus',
    entityId: bus.id,
    details: { plateNumber: bus.plate_number, status },
    req,
  });

  return busResponse(bus);
}

export async function verifyBus(auth, busId, verificationStatus, notes, req) {
  if (!GLOBAL_ROLES.includes(auth.roleKey)) {
    throw new AppError('Only platform administrators can verify buses', 403);
  }

  const existing = await findBus(auth, busId);
  const reviewed = verificationStatus === 'VERIFIED' || verificationStatus === 'REJECTED';

  const bus = await prisma.buses.update({
    where: { id: existing.id },
    data: {
      is_verified: verificationStatus === 'VERIFIED',
      verification_status: verificationStatus,
      verification_notes: notes ?? null,
      verified_by: reviewed ? BigInt(auth.userId) : null,
      verified_at: reviewed ? new Date() : null,
      updated_at: new Date(),
    },
    include: BUS_INCLUDE,
  });

  await recordAudit({
    userId: auth.userId,
    action: 'fleet.bus.verify',
    entityType: 'bus',
    entityId: bus.id,
    details: {
      plateNumber: bus.plate_number,
      verificationStatus,
      notes: notes || null,
    },
    req,
  });

  return busResponse(bus);
}

export default {
  getBus,
  createBus,
  updateBus,
  updateBusStatus,
  verifyBus,
};
