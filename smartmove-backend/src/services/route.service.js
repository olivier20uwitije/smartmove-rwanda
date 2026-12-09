import { prisma } from '../config/database.js';
import { AppError } from '../utils/response.js';
import { recordAudit } from './audit.service.js';

function n(v) { return v == null ? null : Number(v); }
function toId(v, label='id') {
  const num = Number.parseInt(v, 10);
  if (!Number.isFinite(num) || num <= 0) throw new AppError(`Invalid ${label}`, 400);
  return BigInt(num);
}
function canGlobal(auth) { return ['SUPER_ADMIN','ADMIN'].includes(auth.roleKey); }
function canCompany(auth) { return ['TRANSPORT_COMPANY_OWNER','COMPANY_MANAGER'].includes(auth.roleKey); }
function assertCompany(auth) {
  if (!canCompany(auth) || !auth.companyId) throw new AppError('A company context is required', 403);
  return BigInt(auth.companyId);
}

function mapRoute(route) {
  return {
    id: n(route.id),
    companyId: n(route.company_id),
    companyName: route.companies?.name || null,
    originCity: route.origin_city,
    destinationCity: route.destination_city,
    distanceKm: Number(route.distance_km),
    estimatedDurationMinutes: route.estimated_duration_minutes,
    isActive: route.is_active,
    schedulesCount: route._count?.schedules ?? 0,
    createdAt: route.created_at,
  };
}

export async function listRoutes(auth, query = {}) {
  const where = {};
  if (canGlobal(auth)) {
    if (query.companyId) where.company_id = toId(query.companyId, 'company id');
  } else if (canCompany(auth)) {
    where.company_id = assertCompany(auth);
  } else {
    where.is_active = true;
  }
  if (query.search) {
    where.OR = [
      { origin_city: { contains: String(query.search) } },
      { destination_city: { contains: String(query.search) } },
    ];
  }
  const routes = await prisma.routes.findMany({
    where,
    orderBy: [{ origin_city: 'asc' }, { destination_city: 'asc' }],
    take: 200,
    include: { companies: { select: { name: true } }, _count: { select: { schedules: true } } },
  });
  return routes.map(mapRoute);
}

export async function createRoute(auth, payload, req) {
  const companyId = canGlobal(auth) ? toId(payload.companyId || auth.companyId, 'company id') : assertCompany(auth);
  if (canGlobal(auth) && !payload.companyId) throw new AppError('companyId is required', 400);
  const company = await prisma.companies.findUnique({ where: { id: companyId }, select: { id: true } });
  if (!company) throw new AppError('Company not found', 404);

  const origin = String(payload.originCity || '').trim();
  const destination = String(payload.destinationCity || '').trim();
  if (!origin || !destination) throw new AppError('Origin and destination are required', 400);
  if (origin.toLowerCase() === destination.toLowerCase()) throw new AppError('Origin and destination must be different', 400);

  const existing = await prisma.routes.findFirst({ where: { company_id: companyId, origin_city: origin, destination_city: destination } });
  if (existing) throw new AppError('This route already exists for the company', 409);

  const route = await prisma.routes.create({
    data: {
      company_id: companyId,
      origin_city: origin,
      destination_city: destination,
      distance_km: payload.distanceKm ?? 0,
      estimated_duration_minutes: payload.estimatedDurationMinutes ?? 0,
      is_active: payload.isActive !== false,
    },
    include: { companies: { select: { name: true } }, _count: { select: { schedules: true } } },
  });
  await recordAudit({ userId: auth.userId, action: 'route.create', entityType: 'route', entityId: route.id, details: { companyId: n(companyId), origin, destination }, req });
  return mapRoute(route);
}

export async function updateRoute(auth, routeId, payload, req) {
  const id = toId(routeId, 'route id');
  const route = await prisma.routes.findUnique({ where: { id }, include: { companies: { select: { name: true } } } });
  if (!route) throw new AppError('Route not found', 404);
  if (!canGlobal(auth)) {
    const companyId = assertCompany(auth);
    if (String(route.company_id) !== String(companyId)) throw new AppError('You cannot modify another company route', 403);
  }
  const data = {};
  if (payload.originCity !== undefined) data.origin_city = String(payload.originCity).trim();
  if (payload.destinationCity !== undefined) data.destination_city = String(payload.destinationCity).trim();
  if (payload.distanceKm !== undefined) data.distance_km = payload.distanceKm;
  if (payload.estimatedDurationMinutes !== undefined) data.estimated_duration_minutes = payload.estimatedDurationMinutes;
  if (payload.isActive !== undefined) data.is_active = Boolean(payload.isActive);
  if (data.origin_city && data.destination_city && data.origin_city.toLowerCase() === data.destination_city.toLowerCase()) {
    throw new AppError('Origin and destination must be different', 400);
  }

  const updated = await prisma.routes.update({ where: { id }, data, include: { companies: { select: { name: true } }, _count: { select: { schedules: true } } } });
  await recordAudit({ userId: auth.userId, action: 'route.update', entityType: 'route', entityId: id, details: data, req });
  return mapRoute(updated);
}

export async function deleteRoute(auth, routeId, req) {
  const id = toId(routeId, 'route id');
  const route = await prisma.routes.findUnique({ where: { id }, include: { _count: { select: { schedules: true } } } });
  if (!route) throw new AppError('Route not found', 404);
  if (!canGlobal(auth)) {
    const companyId = assertCompany(auth);
    if (String(route.company_id) !== String(companyId)) throw new AppError('You cannot modify another company route', 403);
  }
  if (route._count.schedules > 0) throw new AppError('Cannot delete a route that has schedules. Deactivate it instead.', 409);
  await prisma.routes.delete({ where: { id } });
  await recordAudit({ userId: auth.userId, action: 'route.delete', entityType: 'route', entityId: id, details: null, req });
  return { deleted: true };
}
