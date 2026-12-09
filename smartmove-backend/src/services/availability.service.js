import { prisma } from '../config/database.js';
import { AppError } from '../utils/response.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const OPEN_STATUSES = ['SCHEDULED', 'BOARDING'];
const OCCUPIED_TICKET_STATUSES = ['VALID', 'USED'];
const ACTIVE_BOOKING_STATUSES = ['PENDING', 'CONFIRMED'];

function number(value) {
  if (value === null || value === undefined) return 0;
  return Number(value);
}

function toBigInt(value) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? BigInt(parsed) : null;
}

function startOfDay(value) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function endOfDay(value) {
  return new Date(startOfDay(value).getTime() + DAY_MS);
}

function isoDate(value) {
  const date = new Date(value);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function scopedCompanyId(auth, requestedCompanyId) {
  if (['SUPER_ADMIN', 'ADMIN'].includes(auth.roleKey)) {
    return toBigInt(requestedCompanyId);
  }

  if (auth.roleKey === 'PASSENGER') {
    return null;
  }

  if (!auth.companyId) {
    throw new AppError('A company context is required for this resource', 403);
  }

  return BigInt(auth.companyId);
}

function normaliseText(value, maxLength = 100) {
  const text = String(value || '').trim();
  return text ? text.slice(0, maxLength) : null;
}

function jsonList(value) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function demandLevel(occupancy) {
  if (occupancy >= 80) return 'HIGH';
  if (occupancy >= 50) return 'MEDIUM';
  return 'LOW';
}

function availabilityStatus(available, occupancy) {
  if (available <= 0) return 'SOLD_OUT';
  if (occupancy >= 80) return 'LIMITED';
  return 'AVAILABLE';
}

function operationRecommendation(occupancy, available, minutesToDeparture) {
  if (available <= 0) {
    return 'Sold out. Monitor cancellations and consider extra capacity on this route.';
  }
  if (occupancy >= 80) {
    return 'High demand. Consider adding a second bus or a later departure.';
  }
  if (occupancy < 25 && minutesToDeparture <= 48 * 60) {
    return 'Underbooked close to departure. Promote the fare or consolidate services.';
  }
  if (occupancy < 25) {
    return 'Low load. Promote this departure on passenger channels.';
  }
  return 'Healthy load. Keep the current fare and capacity.';
}

function buildSummary(trips) {
  const capacity = trips.reduce((sum, trip) => sum + trip.capacity, 0);
  const occupied = trips.reduce((sum, trip) => sum + trip.bookedSeats + trip.heldSeats, 0);
  const seatsAvailable = trips.reduce((sum, trip) => sum + trip.seatsAvailable, 0);

  return {
    totalTrips: trips.length,
    totalSeats: capacity,
    seatsAvailable,
    averageOccupancy: capacity > 0 ? Math.round((occupied / capacity) * 100) : 0,
    soldOut: trips.filter((trip) => trip.availabilityStatus === 'SOLD_OUT').length,
    limited: trips.filter((trip) => trip.availabilityStatus === 'LIMITED').length,
    highDemand: trips.filter((trip) => trip.demandLevel === 'HIGH').length,
  };
}

export async function listTripAvailability(auth, query = {}) {
  const now = new Date();
  const companyId = scopedCompanyId(auth, query.companyId);
  const origin = normaliseText(query.origin ?? query.from);
  const destination = normaliseText(query.destination ?? query.to);
  const passengers = Math.max(1, Number.parseInt(query.passengers, 10) || 1);
  const dateValue = normaliseText(query.date, 10);
  const explicitDate = dateValue ? new Date(`${dateValue}T00:00:00`) : null;
  const days = Math.min(60, Math.max(1, Number.parseInt(query.days, 10) || 14));

  if (dateValue && Number.isNaN(explicitDate.getTime())) {
    throw new AppError('Enter a valid travel date', 400);
  }

  const publicEligibility = auth.roleKey === 'PASSENGER';
  const routeWhere = {};
  if (companyId) routeWhere.company_id = companyId;
  if (origin) routeWhere.origin_city = { contains: origin };
  if (destination) routeWhere.destination_city = { contains: destination };
  if (publicEligibility) routeWhere.is_active = true;

  const where = {
    status: { in: OPEN_STATUSES },
    departure_time: explicitDate
      ? { gte: startOfDay(explicitDate), lt: endOfDay(explicitDate) }
      : { gte: now, lt: new Date(now.getTime() + days * DAY_MS) },
  };

  if (publicEligibility) {
    where.buses = {
      is_active: true,
      operational_status: 'ACTIVE',
    };
  }

  if (Object.keys(routeWhere).length > 0) {
    where.routes = routeWhere;
  }

  const schedules = await prisma.schedules.findMany({
    where,
    orderBy: { departure_time: 'asc' },
    take: 150,
    include: {
      routes: {
        select: {
          id: true,
          origin_city: true,
          destination_city: true,
          distance_km: true,
          estimated_duration_minutes: true,
          company_id: true,
          companies: { select: { name: true } },
        },
      },
      buses: {
        select: {
          id: true,
          plate_number: true,
          model: true,
          manufacturer: true,
          bus_type: true,
          manufacturing_year: true,
          photo_url: true,
          amenities: true,
          capacity: true,
          is_verified: true,
          operational_status: true,
        },
      },
      users: { select: { full_name: true } },
    },
  });

  const scheduleIds = schedules.map((schedule) => schedule.id);

  const [ticketCounts, holdCounts, filterRoutes] = await Promise.all([
    scheduleIds.length > 0
      ? prisma.booking_passengers.groupBy({
          by: ['schedule_id'],
          where: {
            schedule_id: { in: scheduleIds },
            ticket_status: { in: OCCUPIED_TICKET_STATUSES },
            bookings: { status: { in: ACTIVE_BOOKING_STATUSES } },
          },
          _count: { _all: true },
        })
      : [],
    scheduleIds.length > 0
      ? prisma.seat_holds.groupBy({
          by: ['schedule_id'],
          where: {
            schedule_id: { in: scheduleIds },
            released_at: null,
            expires_at: { gt: now },
          },
          _count: { _all: true },
        })
      : [],
    prisma.routes.findMany({
      where: {
        is_active: true,
        ...(companyId ? { company_id: companyId } : {}),
      },
      select: {
        origin_city: true,
        destination_city: true,
        company_id: true,
        companies: { select: { id: true, name: true } },
      },
    }),
  ]);

  const bookedBySchedule = new Map(
    ticketCounts.map((row) => [String(row.schedule_id), row._count._all]),
  );
  const heldBySchedule = new Map(
    holdCounts.map((row) => [String(row.schedule_id), row._count._all]),
  );

  const allTrips = schedules.map((schedule) => {
    const capacity = Math.max(0, schedule.buses.capacity);
    const bookedSeats = bookedBySchedule.get(String(schedule.id)) || 0;
    const heldSeats = heldBySchedule.get(String(schedule.id)) || 0;
    const occupied = Math.min(capacity, bookedSeats + heldSeats);
    const seatsAvailable = Math.max(0, capacity - occupied);
    const occupancy = capacity > 0 ? Math.round((occupied / capacity) * 100) : 0;
    const minutesToDeparture = Math.max(
      0,
      Math.round((new Date(schedule.departure_time).getTime() - now.getTime()) / 60000),
    );

    return {
      id: number(schedule.id),
      route: `${schedule.routes.origin_city} to ${schedule.routes.destination_city}`,
      origin: schedule.routes.origin_city,
      destination: schedule.routes.destination_city,
      company: schedule.routes.companies.name,
      operator: schedule.routes.companies.name,
      companyId: number(schedule.routes.company_id),
      busId: number(schedule.buses.id),
      bus: schedule.buses.plate_number,
      busModel: schedule.buses.model,
      busManufacturer: schedule.buses.manufacturer,
      busType: schedule.buses.bus_type,
      busYear: schedule.buses.manufacturing_year,
      busPhotoUrl: schedule.buses.photo_url,
      amenities: jsonList(schedule.buses.amenities),
      driver: schedule.users.full_name,
      capacity,
      bookedSeats,
      heldSeats,
      seatsAvailable,
      occupancy,
      availabilityStatus: availabilityStatus(seatsAvailable, occupancy),
      demandLevel: demandLevel(occupancy),
      departureTime: schedule.departure_time,
      arrivalTime: schedule.arrival_time,
      departureDate: isoDate(schedule.departure_time),
      durationMinutes: schedule.routes.estimated_duration_minutes,
      distanceKm: number(schedule.routes.distance_km),
      basePrice: number(schedule.base_price),
      vipPrice: number(schedule.vip_price),
      fare: number(schedule.base_price),
      rating: null,
      status: schedule.status,
      recommendation: operationRecommendation(occupancy, seatsAvailable, minutesToDeparture),
    };
  });

  const trips = allTrips.filter((trip) => trip.seatsAvailable >= passengers);

  const origins = [...new Set(filterRoutes.map((route) => route.origin_city))].sort();
  const destinations = [...new Set(filterRoutes.map((route) => route.destination_city))].sort();
  const companies = [
    ...new Map(
      filterRoutes.map((route) => [
        String(route.companies.id),
        { id: number(route.companies.id), name: route.companies.name },
      ]),
    ).values(),
  ].sort((a, b) => a.name.localeCompare(b.name));

  return {
    generatedAt: new Date().toISOString(),
    scope: {
      role: auth.roleKey,
      companyId: companyId ? number(companyId) : null,
      companyName: auth.company?.name || null,
    },
    filters: { origins, destinations, companies, date: dateValue || null, days },
    summary: buildSummary(trips),
    trips,
  };
}

export async function listPublicTripAvailability(query = {}) {
  const result = await listTripAvailability(
    {
      roleKey: 'PASSENGER',
      companyId: null,
      company: null,
      permissions: ['schedules.read'],
    },
    query,
  );

  return {
    ...result,
    scope: {
      role: 'PASSENGER',
      companyId: null,
      companyName: null,
    },
  };
}

export default {
  listTripAvailability,
  listPublicTripAvailability,
};
