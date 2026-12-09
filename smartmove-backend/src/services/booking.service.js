import crypto from 'node:crypto';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/response.js';
import { recordAudit } from './audit.service.js';
import { generateBookingRef } from '../utils/generateBookingRef.js';
import { generateTicketNumber, generateTicketToken, hashTicketToken } from '../utils/generateTicketNumber.js';
import { sendAppEmail } from './notification.service.js';
import { env } from '../config/env.js';

const ACTIVE_BOOKING_STATUSES = ['PENDING', 'CONFIRMED'];
const OCCUPIED_TICKET_STATUSES = ['VALID', 'USED'];
const HOLD_MINUTES = 10;

function n(v) { return v == null ? null : Number(v); }
function toId(v, label='id') {
  const num = Number.parseInt(v, 10);
  if (!Number.isFinite(num) || num <= 0) throw new AppError(`Invalid ${label}`, 400);
  return BigInt(num);
}
function money(v) { return Number(v || 0); }
function now() { return new Date(); }
function addMinutes(date, minutes) { return new Date(date.getTime() + minutes * 60 * 1000); }

async function getScheduleOrThrow(scheduleId, tx = prisma) {
  const schedule = await tx.schedules.findUnique({
    where: { id: toId(scheduleId, 'schedule id') },
    include: {
      routes: { include: { companies: { select: { id: true, name: true } } } },
      buses: { include: { seats: { where: { is_active: true }, orderBy: [{ row_num: 'asc' }, { column_num: 'asc' }] } } },
    },
  });
  if (!schedule) throw new AppError('Trip not found', 404);
  return schedule;
}

function assertBookableSchedule(schedule) {
  if (!['SCHEDULED', 'BOARDING'].includes(schedule.status)) {
    throw new AppError('This trip is not open for booking', 409);
  }
  if (new Date(schedule.departure_time) <= now()) {
    throw new AppError('This trip has already departed', 409);
  }
  if (!schedule.buses?.is_active || schedule.buses?.operational_status !== 'ACTIVE') {
    throw new AppError('This vehicle is not available for booking', 409);
  }
  // only block if explicitly unverified when verification is being used
}

async function cleanupExpiredHolds(scheduleId, tx = prisma) {
  await tx.seat_holds.updateMany({
    where: { schedule_id: toId(scheduleId), released_at: null, expires_at: { lte: now() } },
    data: { released_at: now() },
  });
}

async function getSeatState(scheduleId, tx = prisma) {
  const sid = toId(scheduleId);
  await cleanupExpiredHolds(sid, tx);
  const [tickets, holds] = await Promise.all([
    tx.booking_passengers.findMany({
      where: {
        schedule_id: sid,
        ticket_status: { in: OCCUPIED_TICKET_STATUSES },
        bookings: { status: { in: ACTIVE_BOOKING_STATUSES } },
      },
      select: { seat_id: true, ticket_status: true },
    }),
    tx.seat_holds.findMany({
      where: { schedule_id: sid, released_at: null, expires_at: { gt: now() } },
      select: { seat_id: true, user_id: true, hold_token_hash: true, expires_at: true },
    }),
  ]);
  const booked = new Map();
  for (const t of tickets) booked.set(String(t.seat_id), t.ticket_status);
  const held = new Map();
  for (const h of holds) held.set(String(h.seat_id), h);
  return { booked, held };
}

export async function listSeatsForSchedule(scheduleId, auth) {
  const schedule = await getScheduleOrThrow(scheduleId);
  assertBookableSchedule(schedule);
  const { booked, held } = await getSeatState(schedule.id);
  const seats = (schedule.buses.seats || []).map((seat) => {
    const key = String(seat.id);
    const bookedStatus = booked.get(key);
    const hold = held.get(key);
    let status = 'AVAILABLE';
    if (bookedStatus) status = bookedStatus === 'USED' ? 'BOARDED' : 'BOOKED';
    else if (hold) status = 'HELD';
    return {
      id: n(seat.id),
      seatNumber: seat.seat_number,
      row: seat.row_num,
      column: seat.column_num,
      seatType: seat.seat_type,
      status,
      heldByMe: Boolean(auth?.userId && hold && String(hold.user_id) === String(auth.userId)),
      holdExpiresAt: hold?.expires_at || null,
    };
  });
  return {
    schedule: {
      id: n(schedule.id),
      departureTime: schedule.departure_time,
      arrivalTime: schedule.arrival_time,
      status: schedule.status,
      basePrice: money(schedule.base_price),
      vipPrice: money(schedule.vip_price),
      route: {
        origin: schedule.routes.origin_city,
        destination: schedule.routes.destination_city,
        company: schedule.routes.companies?.name || null,
        companyId: n(schedule.routes.company_id),
      },
      bus: {
        id: n(schedule.buses.id),
        plateNumber: schedule.buses.plate_number,
        model: schedule.buses.model,
        capacity: schedule.buses.capacity,
        photoUrl: schedule.buses.photo_url,
      },
    },
    seats,
  };
}

export async function createSeatHold({ scheduleId, seatId, auth }) {
  const schedule = await getScheduleOrThrow(scheduleId);
  assertBookableSchedule(schedule);
  const seat = await prisma.seats.findUnique({ where: { id: toId(seatId, 'seat id') } });
  if (!seat || String(seat.bus_id) !== String(schedule.bus_id) || !seat.is_active) {
    throw new AppError('Selected seat is not valid for this trip', 400);
  }
  const holdToken = crypto.randomBytes(24).toString('hex');
  const holdTokenHash = hashTicketToken(holdToken);
  const expiresAt = addMinutes(now(), HOLD_MINUTES);

  await prisma.$transaction(async (tx) => {
    await cleanupExpiredHolds(schedule.id, tx);
    const [ticket, activeHold] = await Promise.all([
      tx.booking_passengers.findFirst({
        where: {
          schedule_id: schedule.id,
          seat_id: seat.id,
          ticket_status: { in: OCCUPIED_TICKET_STATUSES },
          bookings: { status: { in: ACTIVE_BOOKING_STATUSES } },
        },
        select: { id: true },
      }),
      tx.seat_holds.findFirst({
        where: { schedule_id: schedule.id, seat_id: seat.id, released_at: null, expires_at: { gt: now() } },
        select: { id: true, user_id: true },
      }),
    ]);
    if (ticket) throw new AppError('This seat is already booked', 409);
    if (activeHold && String(activeHold.user_id) !== String(auth.userId)) {
      throw new AppError('This seat is temporarily reserved by another passenger', 409);
    }
    if (activeHold) {
      await tx.seat_holds.update({ where: { id: activeHold.id }, data: { released_at: now() } });
    }
    await tx.seat_holds.create({
      data: {
        schedule_id: schedule.id,
        seat_id: seat.id,
        user_id: BigInt(auth.userId),
        hold_token_hash: holdTokenHash,
        expires_at: expiresAt,
      },
    });
  });

  return { holdToken, expiresAt, seatId: n(seat.id), scheduleId: n(schedule.id), holdMinutes: HOLD_MINUTES };
}

export async function releaseSeatHold({ holdToken, auth }) {
  const holdTokenHash = hashTicketToken(holdToken);
  const hold = await prisma.seat_holds.findUnique({ where: { hold_token_hash: holdTokenHash } });
  if (!hold) throw new AppError('Seat reservation not found', 404);
  if (String(hold.user_id) !== String(auth.userId) && !['SUPER_ADMIN','ADMIN'].includes(auth.roleKey)) {
    throw new AppError('You cannot release this seat reservation', 403);
  }
  if (!hold.released_at) {
    await prisma.seat_holds.update({ where: { id: hold.id }, data: { released_at: now() } });
  }
  return { released: true };
}

function fareForSeat(schedule, seat) {
  return seat.seat_type === 'VIP' ? money(schedule.vip_price) : money(schedule.base_price);
}

export async function createBooking({ auth, payload, req }) {
  const { scheduleId, passengers, holdToken } = payload;
  if (!passengers?.length) throw new AppError('At least one passenger is required', 400);
  const uniqueSeatIds = new Set(passengers.map((p) => String(p.seatId)));
  if (uniqueSeatIds.size !== passengers.length) throw new AppError('Each passenger must have a different seat', 400);

  const result = await prisma.$transaction(async (tx) => {
    const schedule = await getScheduleOrThrow(scheduleId, tx);
    assertBookableSchedule(schedule);
    await cleanupExpiredHolds(schedule.id, tx);

    const seatIds = passengers.map((p) => toId(p.seatId, 'seat id'));
    const seats = await tx.seats.findMany({ where: { id: { in: seatIds }, bus_id: schedule.bus_id, is_active: true } });
    const seatMap = new Map(seats.map((s) => [String(s.id), s]));
    if (seats.length !== seatIds.length) throw new AppError('One or more selected seats are invalid for this trip', 400);

    // lock by checking conflicts inside transaction
    const conflicts = await tx.booking_passengers.findMany({
      where: {
        schedule_id: schedule.id,
        seat_id: { in: seatIds },
        ticket_status: { in: OCCUPIED_TICKET_STATUSES },
        bookings: { status: { in: ACTIVE_BOOKING_STATUSES } },
      },
      select: { seat_id: true },
    });
    if (conflicts.length > 0) {
      const taken = conflicts.map((c) => seatMap.get(String(c.seat_id))?.seat_number).filter(Boolean).join(', ');
      throw new AppError(`Seat(s) already booked: ${taken || 'selected seat(s)'}`, 409);
    }

    // Remove stale cancelled/refunded passenger rows that block unique(schedule_id, seat_id).
    const stale = await tx.booking_passengers.findMany({
      where: { schedule_id: schedule.id, seat_id: { in: seatIds }, ticket_status: { in: ['CANCELLED','REFUNDED'] }, bookings: { status: { in: ['CANCELLED','REFUNDED','COMPLETED'] } } },
      select: { id: true },
    });
    if (stale.length > 0) {
      const staleIds = stale.map((x) => x.id);
      await tx.ticket_scan_history.deleteMany({ where: { booking_passenger_id: { in: staleIds } } });
      await tx.booking_passengers.deleteMany({ where: { id: { in: staleIds } } });
    }

    const holds = await tx.seat_holds.findMany({
      where: { schedule_id: schedule.id, seat_id: { in: seatIds }, released_at: null, expires_at: { gt: now() } },
      select: { id: true, seat_id: true, user_id: true, hold_token_hash: true },
    });
    const holdBySeat = new Map(holds.map((h) => [String(h.seat_id), h]));
    const holdHash = holdToken ? hashTicketToken(holdToken) : null;
    for (const seatId of seatIds) {
      const hold = holdBySeat.get(String(seatId));
      if (hold && String(hold.user_id) !== String(auth.userId)) {
        throw new AppError(`Seat ${seatMap.get(String(seatId))?.seat_number} is temporarily reserved by another passenger`, 409);
      }
      if (holdHash && hold && hold.hold_token_hash !== holdHash && String(hold.user_id) === String(auth.userId)) {
        // allow if user owns hold; different hold token for another seat is not fatal
      }
    }

    const totalAmount = passengers.reduce((sum, p) => sum + fareForSeat(schedule, seatMap.get(String(p.seatId))), 0);
    let bookingRef;
    for (let i = 0; i < 5; i += 1) {
      bookingRef = generateBookingRef();
      const exists = await tx.bookings.findUnique({ where: { booking_ref: bookingRef }, select: { id: true } });
      if (!exists) break;
      if (i === 4) throw new AppError('Could not generate a booking reference. Please try again.', 500);
    }

    const booking = await tx.bookings.create({
      data: {
        booking_ref: bookingRef,
        passenger_id: BigInt(auth.userId),
        schedule_id: schedule.id,
        total_amount: totalAmount,
        status: 'PENDING',
      },
    });

    const createdPassengers = [];
    const qrMap = {};
    for (const p of passengers) {
      const seat = seatMap.get(String(p.seatId));
      let ticketNumber;
      for (let i = 0; i < 5; i += 1) {
        ticketNumber = generateTicketNumber();
        const exists = await tx.booking_passengers.findUnique({ where: { ticket_number: ticketNumber }, select: { id: true } });
        if (!exists) break;
        if (i === 4) throw new AppError('Could not generate a ticket number. Please try again.', 500);
      }
      const qrToken = generateTicketToken();
      const qrTokenHash = hashTicketToken(qrToken);
      qrMap[ticketNumber] = qrToken;
      const row = await tx.booking_passengers.create({
        data: {
          booking_id: booking.id,
          schedule_id: schedule.id,
          seat_id: seat.id,
          passenger_name: String(p.passengerName).trim(),
          passenger_phone: p.passengerPhone ? String(p.passengerPhone).trim() : null,
          passenger_id_number: p.passengerIdNumber ? String(p.passengerIdNumber).trim() : null,
          ticket_number: ticketNumber,
          qr_token_hash: qrTokenHash,
          ticket_status: 'VALID',
        },
      });
      createdPassengers.push({ row, seat, qrToken });
    }

    // Store opaque QR tokens for passenger retrieval (no secrets/payment data).
    await tx.bookings.update({ where: { id: booking.id }, data: { qr_code: JSON.stringify(qrMap) } });

    // consume holds for selected seats owned by user
    await tx.seat_holds.updateMany({
      where: { schedule_id: schedule.id, seat_id: { in: seatIds }, user_id: BigInt(auth.userId), released_at: null },
      data: { released_at: now() },
    });

    await tx.booking_status_history.create({
      data: { booking_id: booking.id, old_status: null, new_status: 'PENDING', changed_by: BigInt(auth.userId), note: 'Booking created; awaiting payment confirmation' },
    });

    return { booking, schedule, createdPassengers, totalAmount };
  });

  await recordAudit({ userId: auth.userId, action: 'BOOKING_CREATED', entityType: 'booking', entityId: result.booking.id, details: { bookingRef: result.booking.booking_ref, scheduleId: n(result.schedule.id), passengers: result.createdPassengers.length }, req });

  return {
    booking: {
      id: n(result.booking.id),
      bookingRef: result.booking.booking_ref,
      status: result.booking.status,
      totalAmount: result.totalAmount,
      scheduleId: n(result.schedule.id),
      departureTime: result.schedule.departure_time,
      arrivalTime: result.schedule.arrival_time,
      origin: result.schedule.routes.origin_city,
      destination: result.schedule.routes.destination_city,
      companyName: result.schedule.routes.companies?.name || null,
      busPlate: result.schedule.buses.plate_number,
    },
    tickets: result.createdPassengers.map(({ row, seat, qrToken }) => ({
      id: n(row.id),
      ticketNumber: row.ticket_number,
      passengerName: row.passenger_name,
      seatNumber: seat.seat_number,
      seatType: seat.seat_type,
      qrToken, // returned once; client can render QR. also stored hashed server-side.
      status: row.ticket_status,
    })),
  };
}

export async function listMyBookings(auth, query = {}) {
  const where = { passenger_id: BigInt(auth.userId) };
  if (query.status) where.status = query.status;
  const bookings = await prisma.bookings.findMany({
    where,
    orderBy: { created_at: 'desc' },
    take: 100,
    include: {
      schedules: { include: { routes: { include: { companies: { select: { name: true } } } }, buses: { select: { plate_number: true, model: true, photo_url: true } } } },
      booking_passengers: { include: { seats: { select: { seat_number: true, seat_type: true } } } },
      payments: { orderBy: { created_at: 'desc' }, take: 1 },
    },
  });
  return bookings.map((b) => ({
    id: n(b.id),
    bookingRef: b.booking_ref,
    status: b.status,
    totalAmount: money(b.total_amount),
    createdAt: b.created_at,
    scheduleId: n(b.schedule_id),
    origin: b.schedules.routes.origin_city,
    destination: b.schedules.routes.destination_city,
    departureTime: b.schedules.departure_time,
    arrivalTime: b.schedules.arrival_time,
    companyName: b.schedules.routes.companies?.name || null,
    busPlate: b.schedules.buses.plate_number,
    busModel: b.schedules.buses.model,
    busPhotoUrl: b.schedules.buses.photo_url,
    paymentStatus: b.payments[0]?.status || 'PENDING',
    tickets: b.booking_passengers.map((t) => ({
      id: n(t.id),
      ticketNumber: t.ticket_number,
      passengerName: t.passenger_name,
      seatNumber: t.seats.seat_number,
      seatType: t.seats.seat_type,
      status: t.ticket_status,
      checkedInAt: t.checked_in_at,
    })),
  }));
}

export async function getBookingById(auth, bookingId) {
  const booking = await prisma.bookings.findUnique({
    where: { id: toId(bookingId, 'booking id') },
    include: {
      users: { select: { id: true, full_name: true, email: true, phone: true } },
      schedules: { include: { routes: { include: { companies: { select: { id: true, name: true } } } }, buses: { select: { id: true, plate_number: true, model: true, manufacturer: true, photo_url: true } } } },
      booking_passengers: { include: { seats: { select: { seat_number: true, seat_type: true } } } },
      payments: { orderBy: { created_at: 'desc' } },
    },
  });
  if (!booking) throw new AppError('Booking not found', 404);
  const isOwner = String(booking.passenger_id) === String(auth.userId);
  const isPrivileged = ['SUPER_ADMIN','ADMIN'].includes(auth.roleKey);
  const sameCompany = auth.companyId && String(booking.schedules.routes.company_id) === String(auth.companyId);
  if (!isOwner && !isPrivileged && !sameCompany) throw new AppError('You do not have access to this booking', 403);
  return {
    id: n(booking.id),
    bookingRef: booking.booking_ref,
    status: booking.status,
    totalAmount: money(booking.total_amount),
    createdAt: booking.created_at,
    passenger: { id: n(booking.users.id), fullName: booking.users.full_name, email: booking.users.email, phone: booking.users.phone },
    schedule: {
      id: n(booking.schedules.id),
      departureTime: booking.schedules.departure_time,
      arrivalTime: booking.schedules.arrival_time,
      status: booking.schedules.status,
      origin: booking.schedules.routes.origin_city,
      destination: booking.schedules.routes.destination_city,
      companyId: n(booking.schedules.routes.company_id),
      companyName: booking.schedules.routes.companies?.name || null,
      busPlate: booking.schedules.buses.plate_number,
      busModel: booking.schedules.buses.model,
      busPhotoUrl: booking.schedules.buses.photo_url,
    },
    tickets: booking.booking_passengers.map((t) => ({
      id: n(t.id), ticketNumber: t.ticket_number, passengerName: t.passenger_name,
      passengerPhone: t.passenger_phone, seatNumber: t.seats.seat_number, seatType: t.seats.seat_type,
      status: t.ticket_status, checkedInAt: t.checked_in_at,
    })),
    payments: booking.payments.map((p) => ({ id: n(p.id), amount: money(p.amount), method: p.method, status: p.status, transactionRef: p.transaction_ref, paidAt: p.paid_at, createdAt: p.created_at })),
  };
}

export async function cancelBooking({ auth, bookingId, reason, req }) {
  const id = toId(bookingId, 'booking id');
  const result = await prisma.$transaction(async (tx) => {
    const booking = await tx.bookings.findUnique({
      where: { id },
      include: { booking_passengers: { select: { id: true, seat_id: true } }, schedules: { select: { departure_time: true, route_id: true } } },
    });
    if (!booking) throw new AppError('Booking not found', 404);
    const isOwner = String(booking.passenger_id) === String(auth.userId);
    const isPrivileged = ['SUPER_ADMIN','ADMIN'].includes(auth.roleKey);
    if (!isOwner && !isPrivileged) throw new AppError('You do not have access to cancel this booking', 403);
    if (['CANCELLED','REFUNDED','COMPLETED'].includes(booking.status)) {
      throw new AppError('This booking can no longer be cancelled', 409);
    }
    // don't cancel after departure
    if (new Date(booking.schedules.departure_time) <= now() && !isPrivileged) {
      throw new AppError('This trip has already departed', 409);
    }
    await tx.bookings.update({ where: { id }, data: { status: 'CANCELLED', updated_at: now() } });
    await tx.booking_passengers.updateMany({ where: { booking_id: id, ticket_status: { not: 'USED' } }, data: { ticket_status: 'CANCELLED' } });
    await tx.booking_status_history.create({ data: { booking_id: id, old_status: booking.status, new_status: 'CANCELLED', changed_by: BigInt(auth.userId), note: reason || 'Cancelled by user' } });
    // release any holds (seats freed by ticket status change)
    await tx.seat_holds.updateMany({ where: { schedule_id: booking.schedule_id, seat_id: { in: booking.booking_passengers.map((p) => p.seat_id) }, released_at: null }, data: { released_at: now() } });
    return booking;
  });
  await recordAudit({ userId: auth.userId, action: 'BOOKING_CANCELLED', entityType: 'booking', entityId: id, details: { reason: reason || null }, req });
  return { id: n(id), status: 'CANCELLED' };
}

