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
function canCompany(auth) { return ['TRANSPORT_COMPANY_OWNER','COMPANY_MANAGER','BOOKING_AGENT'].includes(auth.roleKey); }
function assertCompany(auth) {
  if (!auth.companyId || !['TRANSPORT_COMPANY_OWNER','COMPANY_MANAGER'].includes(auth.roleKey)) {
    throw new AppError('A company context is required', 403);
  }
  return BigInt(auth.companyId);
}

function mapSchedule(s) {
  return {
    id: n(s.id),
    routeId: n(s.route_id),
    busId: n(s.bus_id),
    driverId: n(s.driver_id),
    originCity: s.routes?.origin_city,
    destinationCity: s.routes?.destination_city,
    route: s.routes ? `${s.routes.origin_city} → ${s.routes.destination_city}` : null,
    companyId: n(s.routes?.company_id),
    companyName: s.routes?.companies?.name || null,
    busPlate: s.buses?.plate_number || null,
    busModel: s.buses?.model || null,
    capacity: s.buses?.capacity ?? null,
    driverName: s.users?.full_name || null,
    departureTime: s.departure_time,
    arrivalTime: s.arrival_time,
    basePrice: Number(s.base_price),
    vipPrice: Number(s.vip_price),
    status: s.status,
    bookingsCount: s._count?.bookings ?? 0,
    createdAt: s.created_at,
  };
}

async function ensureOwnedRouteCompany(auth, routeId) {
  const route = await prisma.routes.findUnique({ where: { id: toId(routeId,'route id') }, select: { id:true, company_id:true, is_active:true, origin_city:true, destination_city:true } });
  if (!route) throw new AppError('Route not found', 404);
  if (!canGlobal(auth)) {
    const companyId = assertCompany(auth);
    if (String(route.company_id) !== String(companyId)) throw new AppError('You cannot use another company route', 403);
  }
  return route;
}

async function ensureOwnedBus(auth, busId) {
  const bus = await prisma.buses.findUnique({ where: { id: toId(busId,'bus id') }, select: { id:true, company_id:true, is_active:true, operational_status:true, capacity:true, plate_number:true } });
  if (!bus) throw new AppError('Bus not found', 404);
  if (!canGlobal(auth)) {
    const companyId = assertCompany(auth);
    if (String(bus.company_id) !== String(companyId)) throw new AppError('You cannot use another company bus', 403);
  }
  return bus;
}

async function ensureDriverInCompany(companyId, driverId) {
  const driver = await prisma.users.findUnique({ where: { id: toId(driverId,'driver id') }, include: { roles: true, company_staff: true } });
  if (!driver) throw new AppError('Driver not found', 404);
  if (driver.roles?.name !== 'DRIVER') throw new AppError('Selected user is not a driver', 400);
  const inCompany = (driver.company_staff || []).some((s) => String(s.company_id) === String(companyId));
  if (!inCompany) throw new AppError('Driver does not belong to this company', 400);
  if (!driver.is_active) throw new AppError('Driver account is inactive', 400);
  return driver;
}

export async function listSchedules(auth, query = {}) {
  const where = {};
  if (canGlobal(auth)) {
    if (query.companyId) where.routes = { company_id: toId(query.companyId,'company id') };
  } else if (auth.companyId && canCompany(auth)) {
    where.routes = { company_id: BigInt(auth.companyId) };
  } else if (auth.roleKey === 'DRIVER') {
    where.driver_id = BigInt(auth.userId);
  } else {
    throw new AppError('You do not have permission to read schedules', 403);
  }
  if (query.status) where.status = String(query.status).toUpperCase();
  const rows = await prisma.schedules.findMany({
    where,
    orderBy: { departure_time: 'desc' },
    take: 200,
    include: {
      routes: { include: { companies: { select: { name: true } } } },
      buses: { select: { plate_number: true, model: true, capacity: true } },
      users: { select: { full_name: true } },
      _count: { select: { bookings: true } },
    },
  });
  return rows.map(mapSchedule);
}

export async function createSchedule(auth, payload, req) {
  if (!canGlobal(auth) && !['TRANSPORT_COMPANY_OWNER','COMPANY_MANAGER'].includes(auth.roleKey)) {
    throw new AppError('You do not have permission to create schedules', 403);
  }
  const route = await ensureOwnedRouteCompany(auth, payload.routeId);
  const bus = await ensureOwnedBus(auth, payload.busId);
  if (String(route.company_id) !== String(bus.company_id)) throw new AppError('Bus and route must belong to the same company', 400);
  if (!bus.is_active || bus.operational_status !== 'ACTIVE') throw new AppError('Bus must be active before scheduling', 400);
  const driver = await ensureDriverInCompany(route.company_id, payload.driverId);

  const departure = new Date(payload.departureTime);
  const arrival = new Date(payload.arrivalTime);
  if (Number.isNaN(departure.getTime()) || Number.isNaN(arrival.getTime())) throw new AppError('Invalid departure or arrival time', 400);
  if (arrival <= departure) throw new AppError('Arrival time must be after departure time', 400);
  if (departure < new Date()) throw new AppError('Departure time must be in the future', 400);
  const basePrice = Number(payload.basePrice);
  const vipPrice = Number(payload.vipPrice ?? payload.basePrice);
  if (!Number.isFinite(basePrice) || basePrice <= 0) throw new AppError('Base price must be greater than 0', 400);
  if (!Number.isFinite(vipPrice) || vipPrice <= 0) throw new AppError('VIP price must be greater than 0', 400);

  // prevent overlapping trips for same bus
  const overlap = await prisma.schedules.findFirst({
    where: {
      bus_id: bus.id,
      status: { in: ['SCHEDULED','BOARDING','DEPARTED'] },
      departure_time: { lt: arrival },
      arrival_time: { gt: departure },
    },
    select: { id: true },
  });
  if (overlap) throw new AppError('This bus already has an overlapping trip', 409);

  const created = await prisma.schedules.create({
    data: {
      route_id: route.id,
      bus_id: bus.id,
      driver_id: driver.id,
      departure_time: departure,
      arrival_time: arrival,
      base_price: basePrice,
      vip_price: vipPrice,
      status: String(payload.status || 'SCHEDULED').toUpperCase(),
    },
    include: {
      routes: { include: { companies: { select: { name: true } } } },
      buses: { select: { plate_number: true, model: true, capacity: true } },
      users: { select: { full_name: true } },
      _count: { select: { bookings: true } },
    },
  });
  await recordAudit({ userId: auth.userId, action: 'schedule.create', entityType: 'schedule', entityId: created.id, details: { routeId: n(route.id), busId: n(bus.id) }, req });
  return mapSchedule(created);
}

export async function updateSchedule(auth, scheduleId, payload, req) {
  if (!canGlobal(auth) && !['TRANSPORT_COMPANY_OWNER','COMPANY_MANAGER'].includes(auth.roleKey)) {
    throw new AppError('You do not have permission to update schedules', 403);
  }
  const id = toId(scheduleId, 'schedule id');
  const existing = await prisma.schedules.findUnique({ where: { id }, include: { routes: true } });
  if (!existing) throw new AppError('Schedule not found', 404);
  if (!canGlobal(auth)) {
    const companyId = assertCompany(auth);
    if (String(existing.routes.company_id) !== String(companyId)) throw new AppError('You cannot modify another company schedule', 403);
  }

  const data = {};
  if (payload.routeId !== undefined) { const route = await ensureOwnedRouteCompany(auth, payload.routeId); data.route_id = route.id; }
  if (payload.busId !== undefined) { const bus = await ensureOwnedBus(auth, payload.busId); data.bus_id = bus.id; }
  if (payload.driverId !== undefined) { const companyId = (await prisma.routes.findUnique({where:{id:data.route_id||existing.route_id},select:{company_id:true}})).company_id; const d = await ensureDriverInCompany(companyId, payload.driverId); data.driver_id = d.id; }
  if (payload.departureTime !== undefined) data.departure_time = new Date(payload.departureTime);
  if (payload.arrivalTime !== undefined) data.arrival_time = new Date(payload.arrivalTime);
  if (payload.basePrice !== undefined) data.base_price = Number(payload.basePrice);
  if (payload.vipPrice !== undefined) data.vip_price = Number(payload.vipPrice);
  if (payload.status !== undefined) data.status = String(payload.status).toUpperCase();

  const dep = data.departure_time || existing.departure_time;
  const arr = data.arrival_time || existing.arrival_time;
  if (arr <= dep) throw new AppError('Arrival time must be after departure time', 400);

  // overlap check when time/bus changes
  const busId = data.bus_id || existing.bus_id;
  const overlap = await prisma.schedules.findFirst({
    where: { id: { not: id }, bus_id: busId, status: { in: ['SCHEDULED','BOARDING','DEPARTED'] }, departure_time: { lt: arr }, arrival_time: { gt: dep } },
    select: { id: true },
  });
  if (overlap) throw new AppError('This bus already has an overlapping trip', 409);

  const updated = await prisma.schedules.update({
    where: { id },
    data,
    include: { routes: { include: { companies: { select: { name: true } } } }, buses: { select: { plate_number: true, model: true, capacity: true } }, users: { select: { full_name: true } }, _count: { select: { bookings: true } } },
  });
  await recordAudit({ userId: auth.userId, action: 'schedule.update', entityType: 'schedule', entityId: id, details: payload, req });
  return mapSchedule(updated);
}
