import crypto from 'node:crypto';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/response.js';
import { recordAudit } from './audit.service.js';
import { buildTicketQrValue, verifyTicketPayload } from '../utils/ticketQr.js';

function n(v){ return v == null ? null : Number(v); }
function toId(v,label='id'){ const num=Number.parseInt(v,10); if(!Number.isFinite(num)||num<=0) throw new AppError(`Invalid ${label}`,400); return BigInt(num); }
function now(){ return new Date(); }

function ticketDisplayStatus(ticket, booking, schedule) {
  if (ticket.ticket_status === 'CANCELLED' || booking.status === 'CANCELLED') return 'CANCELLED';
  if (booking.status === 'REFUNDED' || ticket.ticket_status === 'REFUNDED') return 'CANCELLED';
  if (ticket.ticket_status === 'USED' || ticket.checked_in_at) return 'BOARDED';
  if (schedule?.departure_time && new Date(schedule.departure_time) < now() && ['ARRIVED','CANCELLED'].includes(schedule?.status)) return 'EXPIRED';
  if (booking.status === 'CONFIRMED' && ticket.ticket_status === 'VALID') {
    if (schedule?.status === 'BOARDING') return 'READY_FOR_BOARDING';
    return 'CONFIRMED';
  }
  if (schedule?.departure_time && new Date(schedule.departure_time) < now() && ticket.ticket_status === 'VALID') return 'EXPIRED';
  return booking.status === 'PENDING' ? 'PENDING' : 'CONFIRMED';
}

function canAccessCompany(auth, companyId) {
  if (['SUPER_ADMIN','ADMIN'].includes(auth.roleKey)) return true;
  return auth.companyId && String(auth.companyId) === String(companyId);
}

function qrPayloadForTicket(ticket, booking) {
  // Prefer opaque stored token (generated at booking time) for QR.
  try {
    const map = booking?.qr_code ? JSON.parse(booking.qr_code) : null;
    if (map && typeof map === 'object' && map[ticket.ticket_number]) return map[ticket.ticket_number];
  } catch {}
  if (ticket.qr_token_hash && ticket.qr_code && typeof ticket.qr_code === 'string' && !ticket.qr_code.startsWith('{')) return ticket.qr_code;
  return buildTicketQrValue(ticket.ticket_number);
}

export async function getMyTickets(auth) {
  const rows = await prisma.booking_passengers.findMany({
    where: { bookings: { passenger_id: BigInt(auth.userId) } },
    orderBy: { id: 'desc' },
    take: 200,
    include: {
      seats: { select: { seat_number: true, seat_type: true } },
      bookings: {
        include: {
          payments: { orderBy: { created_at: 'desc' }, take: 1 },
          schedules: {
            include: {
              routes: { include: { companies: { select: { id: true, name: true } } } },
              buses: { select: { plate_number: true, model: true, photo_url: true, manufacturer: true } },
            },
          },
        },
      },
    },
  });

  return rows.map((t) => {
    const b = t.bookings;
    const s = b.schedules;
    const payment = b.payments[0] || null;
    const displayStatus = ticketDisplayStatus(t, b, s);
    return {
      id: n(t.id),
      ticketNumber: t.ticket_number,
      bookingRef: b.booking_ref,
      passengerName: t.passenger_name,
      passengerPhone: t.passenger_phone,
      seatNumber: t.seats.seat_number,
      seatType: t.seats.seat_type,
      fare: t.seats.seat_type === 'VIP' ? Number(s.vip_price) : Number(s.base_price),
      totalBookingAmount: Number(b.total_amount),
      status: displayStatus,
      rawTicketStatus: t.ticket_status,
      bookingStatus: b.status,
      paymentStatus: payment?.status || 'PENDING',
      checkedInAt: t.checked_in_at,
      origin: s.routes.origin_city,
      destination: s.routes.destination_city,
      departureTime: s.departure_time,
      arrivalTime: s.arrival_time,
      companyName: s.routes.companies?.name || null,
      companyId: n(s.routes.company_id),
      busPlate: s.buses.plate_number,
      busModel: s.buses.model,
      busPhotoUrl: s.buses.photo_url,
      qrValue: qrPayloadForTicket(t, b),
      scheduleId: n(s.id),
    };
  });
}

export async function getTicketById(auth, ticketId) {
  const t = await prisma.booking_passengers.findUnique({
    where: { id: toId(ticketId, 'ticket id') },
    include: {
      seats: { select: { seat_number: true, seat_type: true } },
      bookings: {
        include: {
          users: { select: { id: true, full_name: true, email: true } },
          payments: { orderBy: { created_at: 'desc' }, take: 1 },
          schedules: { include: { routes: { include: { companies: { select: { id: true, name: true } } } }, buses: { select: { plate_number: true, model: true, photo_url: true, manufacturer: true } } } },
        },
      },
    },
  });
  if (!t) throw new AppError('Ticket not found', 404);
  const b = t.bookings;
  const isOwner = String(b.passenger_id) === String(auth.userId);
  const companyId = n(b.schedules.routes.company_id);
  if (!isOwner && !canAccessCompany(auth, companyId)) throw new AppError('You do not have access to this ticket', 403);
  const s = b.schedules;
  const payment = b.payments[0] || null;
  return {
    id: n(t.id),
    ticketNumber: t.ticket_number,
    bookingRef: b.booking_ref,
    passengerName: t.passenger_name,
    passengerPhone: t.passenger_phone,
    seatNumber: t.seats.seat_number,
    seatType: t.seats.seat_type,
    fare: t.seats.seat_type === 'VIP' ? Number(s.vip_price) : Number(s.base_price),
    status: ticketDisplayStatus(t,b,s),
    bookingStatus: b.status,
    paymentStatus: payment?.status || 'PENDING',
    checkedInAt: t.checked_in_at,
    origin: s.routes.origin_city,
    destination: s.routes.destination_city,
    departureTime: s.departure_time,
    arrivalTime: s.arrival_time,
    companyName: s.routes.companies?.name || null,
    companyId,
    busPlate: s.buses.plate_number,
    busModel: s.buses.model,
    busPhotoUrl: s.buses.photo_url,
    qrValue: qrPayloadForTicket(t, b),
    scheduleId: n(s.id),
  };
}

async function findTicketByQrOrNumber({ qrValue, ticketNumber }, tx = prisma) {
  let resolvedTicketNumber = ticketNumber ? String(ticketNumber).trim() : null;
  if (qrValue) {
    const raw = String(qrValue).trim();
    const verified = verifyTicketPayload(raw);
    if (verified.ok) {
      resolvedTicketNumber = verified.ticketNumber;
    } else if (/^SMT-/i.test(raw) || /^[A-Z0-9-]{6,40}$/i.test(raw)) {
      resolvedTicketNumber = raw;
    } else {
      const tokenHash = crypto.createHash('sha256').update(raw).digest('hex');
      const byHash = await tx.booking_passengers.findFirst({ where: { qr_token_hash: tokenHash }, select: { ticket_number: true } });
      if (byHash) resolvedTicketNumber = byHash.ticket_number;
    }
  }
  if (!resolvedTicketNumber) return { error: 'INVALID_TICKET', ticket: null, resolvedTicketNumber: null };
  const ticket = await tx.booking_passengers.findUnique({
    where: { ticket_number: resolvedTicketNumber },
    include: {
      seats: { select: { seat_number: true } },
      bookings: { include: { users: { select: { full_name: true } }, schedules: { include: { routes: { select: { origin_city: true, destination_city: true, company_id: true } }, buses: { select: { plate_number: true } } } } } },
    },
  });
  if (!ticket) return { error: 'INVALID_TICKET', ticket: null, resolvedTicketNumber };
  return { error: null, ticket, resolvedTicketNumber };
}

export async function scanTicket({ auth, qrValue, ticketNumber, scheduleId, req }) {
  if (!['SUPER_ADMIN','ADMIN','TICKET_AGENT','CONDUCTOR','COMPANY_MANAGER','TRANSPORT_COMPANY_OWNER'].includes(auth.roleKey)) {
    throw new AppError('You do not have permission to scan tickets', 403);
  }
  if (!qrValue && !ticketNumber) throw new AppError('QR value or ticket number is required', 400);

  const result = await prisma.$transaction(async (tx) => {
    const lookup = await findTicketByQrOrNumber({ qrValue, ticketNumber }, tx);
    if (!lookup.ticket) {
      return { result: 'INVALID', ticket: null, message: 'INVALID TICKET — TICKET NOT RECOGNIZED.' };
    }
    const ticket = lookup.ticket;
    const companyId = n(ticket.bookings.schedules.routes.company_id);
    if (auth.companyId && String(auth.companyId) !== String(companyId)) {
      await tx.ticket_scan_history.create({ data: { booking_passenger_id: ticket.id, inspector_id: BigInt(auth.userId), scan_result: 'INVALID' } });
      return { result: 'UNAUTHORIZED', ticket, message: 'INVALID TICKET — TICKET NOT RECOGNIZED.' };
    }
    if (scheduleId && String(ticket.schedule_id) !== String(toId(scheduleId,'schedule id'))) {
      await tx.ticket_scan_history.create({ data: { booking_passenger_id: ticket.id, inspector_id: BigInt(auth.userId), scan_result: 'INVALID' } });
      return { result: 'WRONG_TRIP', ticket, message: 'WRONG TRIP — TICKET BELONGS TO ANOTHER JOURNEY.' };
    }

    let scanResult = 'ACCEPTED';
    let message = 'VALID — BOARDING ALLOWED.';
    if (ticket.ticket_status === 'USED' || ticket.checked_in_at) { scanResult = 'ALREADY_USED'; message = 'ALREADY USED — TICKET HAS BEEN SCANNED.'; }
    else if (ticket.ticket_status === 'CANCELLED' || ticket.bookings.status === 'CANCELLED' || ticket.bookings.status === 'REFUNDED') { scanResult = 'CANCELLED'; message = 'CANCELLED — BOARDING NOT ALLOWED.'; }
    else if (ticket.ticket_status === 'REFUNDED') { scanResult = 'INVALID'; message = 'INVALID TICKET — TICKET NOT RECOGNIZED.'; }
    else if (ticket.bookings.status !== 'CONFIRMED') { scanResult = 'UNPAID'; message = 'PAYMENT NOT CONFIRMED — VERIFY PAYMENT.'; }
    else {
      const updated = await tx.booking_passengers.updateMany({
        where: { id: ticket.id, ticket_status: 'VALID', checked_in_at: null },
        data: { ticket_status: 'USED', first_scanned_at: ticket.first_scanned_at || now(), checked_in_at: now() },
      });
      if (updated.count !== 1) {
        scanResult = 'ALREADY_USED';
        message = 'ALREADY USED — TICKET HAS BEEN SCANNED.';
      }
    }

    await tx.ticket_scan_history.create({ data: { booking_passenger_id: ticket.id, inspector_id: BigInt(auth.userId), scan_result: scanResult } });
    return { result: scanResult, ticket, message };
  });

  await recordAudit({ userId: auth.userId, action: 'TICKET_SCANNED', entityType: 'ticket', entityId: result.ticket?.id || null, details: { result: result.result, ticketNumber: result.ticket?.ticket_number || null, scheduleId: scheduleId || null }, req });

  const t = result.ticket;
  return {
    ok: result.result === 'ACCEPTED',
    result: result.result,
    message: result.message,
    ticket: t ? {
      ticketNumber: t.ticket_number,
      passengerName: t.passenger_name,
      seat: t.seats?.seat_number,
      bookingRef: t.bookings.booking_ref,
      route: `${t.bookings.schedules.routes.origin_city} -> ${t.bookings.schedules.routes.destination_city}`,
      bus: t.bookings.schedules.buses.plate_number,
      departureTime: t.bookings.schedules.departure_time,
      bookingStatus: t.bookings.status,
      ticketStatus: result.result === 'ACCEPTED' ? 'USED' : t.ticket_status,
    } : null,
  };
}

export async function getTripManifest(auth, scheduleId) {
  if (!['SUPER_ADMIN','ADMIN','TICKET_AGENT','CONDUCTOR','COMPANY_MANAGER','TRANSPORT_COMPANY_OWNER','DRIVER'].includes(auth.roleKey)) {
    throw new AppError('You do not have permission to view the manifest', 403);
  }
  const schedule = await prisma.schedules.findUnique({
    where: { id: toId(scheduleId, 'schedule id') },
    include: { routes: { include: { companies: { select: { id: true, name: true } } } }, buses: { select: { plate_number: true, model: true } } },
  });
  if (!schedule) throw new AppError('Trip not found', 404);
  const companyId = n(schedule.routes.company_id);
  if (auth.companyId && String(auth.companyId) !== String(companyId)) throw new AppError('You do not have access to this trip', 403);

  const passengers = await prisma.booking_passengers.findMany({
    where: { schedule_id: schedule.id, bookings: { status: { in: ['PENDING','CONFIRMED','CANCELLED','REFUNDED','COMPLETED'] } } },
    orderBy: [{ seats: { seat_number: 'asc' } }],
    include: {
      seats: { select: { seat_number: true, seat_type: true } },
      bookings: { select: { booking_ref: true, status: true, passenger_id: true, users: { select: { full_name: true } }, payments: { orderBy: { created_at: 'desc' }, take: 1 } } },
    },
  });

  const items = passengers.map((t) => {
    const paymentStatus = t.bookings.payments[0]?.status || 'PENDING';
    return {
      id: n(t.id),
      passengerName: t.passenger_name,
      bookingPassengerAccount: t.bookings.users?.full_name || null,
      ticketNumber: t.ticket_number,
      bookingRef: t.bookings.booking_ref,
      seatNumber: t.seats.seat_number,
      seatType: t.seats.seat_type,
      bookingStatus: t.bookings.status,
      paymentStatus,
      boardingStatus: t.checked_in_at ? 'BOARDED' : (t.ticket_status === 'CANCELLED' || ['CANCELLED','REFUNDED'].includes(t.bookings.status) ? 'CANCELLED' : 'NOT_BOARDED'),
      checkedInAt: t.checked_in_at,
      ticketStatus: t.ticket_status,
    };
  });

  const confirmed = items.filter((i) => ['CONFIRMED','COMPLETED'].includes(i.bookingStatus));
  return {
    schedule: {
      id: n(schedule.id),
      origin: schedule.routes.origin_city,
      destination: schedule.routes.destination_city,
      departureTime: schedule.departure_time,
      arrivalTime: schedule.arrival_time,
      status: schedule.status,
      companyName: schedule.routes.companies?.name || null,
      busPlate: schedule.buses.plate_number,
      busModel: schedule.buses.model,
    },
    stats: {
      totalConfirmedPassengers: confirmed.length,
      totalBoarded: items.filter((i) => i.boardingStatus === 'BOARDED').length,
      notYetBoarded: confirmed.filter((i) => i.boardingStatus === 'NOT_BOARDED').length,
      cancelledBookings: items.filter((i) => ['CANCELLED','REFUNDED'].includes(i.bookingStatus)).length,
    },
    items,
  };
}

