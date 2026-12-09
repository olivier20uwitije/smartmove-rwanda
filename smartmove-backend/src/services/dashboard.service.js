import { prisma } from '../config/database.js';
import {
  CANONICAL_ROLES,
  buildNavigation,
  buildQuickActions,
  getRoleDefinition,
} from '../config/roles.js';
import { AppError } from '../utils/response.js';
import { hashPassword } from '../utils/password.js';
import { recordAudit, recordSecurityEvent } from './audit.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;

function number(value) {
  if (value === null || value === undefined) return 0;
  return Number(value);
}

function startOfToday() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function startOfDaysAgo(days) {
  const date = startOfToday();
  date.setDate(date.getDate() - (days - 1));
  return date;
}

function isoDate(value) {
  return new Date(value).toISOString().slice(0, 10);
}

function shortDate(value) {
  return new Date(value).toLocaleDateString('en-RW', { month: 'short', day: 'numeric' });
}

function can(auth, permission) {
  return auth.permissions.includes('*') || auth.permissions.includes(permission);
}

function assertPermission(auth, permission) {
  if (!can(auth, permission)) {
    throw new AppError('You do not have permission to access this resource', 403);
  }
}

function companyIdOrThrow(auth) {
  if (!auth.companyId) {
    throw new AppError('A company context is required for this resource', 403);
  }
  return BigInt(auth.companyId);
}

function scheduleCompanyWhere(companyId) {
  return { routes: { company_id: companyId } };
}

function bookingCompanyWhere(companyId) {
  return { schedules: { routes: { company_id: companyId } } };
}

function paymentCompanyWhere(companyId) {
  return { bookings: { schedules: { routes: { company_id: companyId } } } };
}

function complaintCompanyWhere(companyId) {
  return { bookings: { schedules: { routes: { company_id: companyId } } } };
}

function ticketCompanyWhere(companyId) {
  return { bookings: { schedules: { routes: { company_id: companyId } } } };
}

function parsePaging(query) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  return { page, limit, skip: (page - 1) * limit };
}

function buildPagination(total, page, limit) {
  return {
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    hasNext: page * limit < total,
    hasPrevious: page > 1,
  };
}

const BOOKING_STATUS = ['PENDING', 'CONFIRMED', 'CANCELLED', 'REFUNDED', 'COMPLETED'];
const SCHEDULE_STATUS = ['SCHEDULED', 'BOARDING', 'DEPARTED', 'ARRIVED', 'CANCELLED'];
const TICKET_STATUS = ['VALID', 'USED', 'CANCELLED', 'REFUNDED'];
const COMPLAINT_STATUS = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
const REFUND_STATUS = ['REQUESTED', 'APPROVED', 'REJECTED', 'PROCESSED'];

function safeStatus(value, allowed) {
  return allowed.includes(String(value || '').toUpperCase())
    ? String(value).toUpperCase()
    : undefined;
}

function activity(id, title, description, at, status = null, tone = 'info') {
  return {
    id: String(id),
    title,
    description,
    time: at,
    status,
    tone,
  };
}

async function getRevenueSeries(where, days = 7) {
  const since = startOfDaysAgo(days);
  const payments = await prisma.payments.findMany({
    where: {
      ...where,
      status: 'SUCCESS',
      paid_at: { gte: since },
    },
    select: { paid_at: true, amount: true },
  });

  const buckets = new Map();
  for (let index = 0; index < days; index += 1) {
    const date = new Date(startOfDaysAgo(days));
    date.setDate(date.getDate() + index);
    buckets.set(isoDate(date), 0);
  }

  for (const payment of payments) {
    if (!payment.paid_at) continue;
    const key = isoDate(payment.paid_at);
    if (buckets.has(key)) {
      buckets.set(key, buckets.get(key) + number(payment.amount));
    }
  }

  return [...buckets.entries()].map(([date, value]) => ({
    label: shortDate(date),
    value: Math.round(value),
  }));
}

async function getBookingSeries(where, days = 7) {
  const since = startOfDaysAgo(days);
  const bookings = await prisma.bookings.findMany({
    where: { ...where, created_at: { gte: since } },
    select: { created_at: true },
  });

  const buckets = new Map();
  for (let index = 0; index < days; index += 1) {
    const date = new Date(startOfDaysAgo(days));
    date.setDate(date.getDate() + index);
    buckets.set(isoDate(date), 0);
  }

  for (const booking of bookings) {
    const key = isoDate(booking.created_at);
    if (buckets.has(key)) buckets.set(key, buckets.get(key) + 1);
  }

  return [...buckets.entries()].map(([date, value]) => ({
    label: shortDate(date),
    value,
  }));
}

async function getStatusSeries(model, where, field, allowed) {
  const rows = await prisma[model].groupBy({
    by: [field],
    where,
    _count: { _all: true },
  });

  return allowed.map((status) => {
    const row = rows.find((item) => item[field] === status);
    return { label: status.replaceAll('_', ' '), value: row?._count?._all || 0, key: status };
  });
}

async function getNotifications(userId) {
  const [unread, items] = await Promise.all([
    prisma.notifications.count({ where: { user_id: BigInt(userId), is_read: false } }),
    prisma.notifications.findMany({
      where: { user_id: BigInt(userId) },
      orderBy: { created_at: 'desc' },
      take: 8,
      select: {
        id: true,
        title: true,
        message: true,
        channel: true,
        is_read: true,
        created_at: true,
      },
    }),
  ]);

  return {
    unreadCount: unread,
    items: items.map((item) => ({
      id: number(item.id),
      title: item.title,
      message: item.message,
      channel: item.channel,
      isRead: item.is_read,
      createdAt: item.created_at,
    })),
  };
}

function baseSummary(auth) {
  const definition = getRoleDefinition(auth.roleKey);
  return {
    user: auth.user,
    role: {
      key: definition.key,
      label: definition.label,
      shortLabel: definition.shortLabel,
      description: definition.description,
      route: definition.route,
      readOnly: definition.readOnly,
      companyScoped: definition.companyScoped,
    },
    company: auth.company,
    permissions: auth.permissions,
    navigation: buildNavigation(definition.key),
    quickActions: buildQuickActions(definition.key),
  };
}

async function auditRecent(auth, take = 6) {
  const logs = await prisma.audit_logs.findMany({
    orderBy: { created_at: 'desc' },
    take,
    include: { users: { select: { full_name: true } } },
  });

  return logs.map((log) =>
    activity(
      log.id,
      log.action.replaceAll('_', ' ').toLowerCase(),
      `${log.users?.full_name || 'System'} · ${log.entity_type}${
        log.entity_id ? ` #${log.entity_id}` : ''
      }`,
      log.created_at,
      'recorded',
      'neutral',
    ),
  );
}

async function bookingRecent(where, take = 6) {
  const bookings = await prisma.bookings.findMany({
    where,
    orderBy: { created_at: 'desc' },
    take,
    include: {
      users: { select: { full_name: true } },
      schedules: {
        include: {
          routes: { select: { origin_city: true, destination_city: true } },
        },
      },
    },
  });

  return bookings.map((booking) =>
    activity(
      booking.id,
      booking.booking_ref,
      `${booking.users.full_name} · ${booking.schedules.routes.origin_city} → ${booking.schedules.routes.destination_city}`,
      booking.created_at,
      booking.status,
      booking.status === 'CANCELLED' ? 'danger' : booking.status === 'CONFIRMED' ? 'success' : 'info',
    ),
  );
}

async function summarySuperAdmin(auth) {
  const today = startOfToday();
  const [
    users,
    activeUsers,
    companies,
    pendingCompanies,
    bookings,
    bookingsToday,
    revenue,
    openComplaints,
    upcomingSchedules,
    auditToday,
    revenueSeries,
    bookingStatus,
    recent,
  ] = await Promise.all([
    prisma.users.count(),
    prisma.users.count({ where: { is_active: true } }),
    prisma.companies.count(),
    prisma.companies.count({ where: { is_verified: false } }),
    prisma.bookings.count(),
    prisma.bookings.count({ where: { created_at: { gte: today } } }),
    prisma.payments.aggregate({ where: { status: 'SUCCESS' }, _sum: { amount: true } }),
    prisma.complaints.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
    prisma.schedules.count({
      where: { departure_time: { gte: new Date() }, status: { in: ['SCHEDULED', 'BOARDING'] } },
    }),
    prisma.audit_logs.count({ where: { created_at: { gte: today } } }),
    getRevenueSeries({}, 7),
    getStatusSeries('bookings', {}, 'status', BOOKING_STATUS),
    auditRecent(auth),
  ]);

  return {
    stats: [
      { key: 'users', label: 'Total users', value: users, hint: `${activeUsers} active`, icon: 'Users', tone: 'blue' },
      { key: 'companies', label: 'Transport companies', value: companies, hint: `${pendingCompanies} awaiting approval`, icon: 'Building2', tone: 'indigo' },
      { key: 'bookings', label: 'Bookings', value: bookings, hint: `${bookingsToday} today`, icon: 'Ticket', tone: 'sky' },
      { key: 'revenue', label: 'Platform revenue', value: number(revenue._sum.amount), format: 'currency', hint: 'Successful payments', icon: 'Wallet', tone: 'emerald' },
      { key: 'support', label: 'Open support', value: openComplaints, hint: 'Open or in progress', icon: 'Headset', tone: 'amber' },
      { key: 'schedules', label: 'Upcoming trips', value: upcomingSchedules, hint: 'Scheduled or boarding', icon: 'CalendarClock', tone: 'violet' },
      { key: 'audit', label: 'Audit events today', value: auditToday, hint: 'Administrative activity', icon: 'ScrollText', tone: 'slate' },
      { key: 'pending', label: 'Pending approvals', value: pendingCompanies, hint: 'Company registrations', icon: 'ShieldCheck', tone: 'rose' },
    ],
    charts: [
      { key: 'revenue', title: 'Revenue · last 7 days', type: 'bar', tone: 'emerald', data: revenueSeries },
      { key: 'bookings', title: 'Bookings by status', type: 'bar', tone: 'sky', data: bookingStatus },
    ],
    recentActivities: recent,
  };
}

async function summaryAdmin(auth) {
  const summary = await summarySuperAdmin(auth);
  summary.stats = summary.stats.filter((item) => item.key !== 'audit');
  summary.charts = summary.charts.slice(0, 2);
  return summary;
}

async function summaryCompany(auth) {
  const companyId = companyIdOrThrow(auth);
  const today = startOfToday();
  const [company, buses, activeBuses, staff, bookings, bookingsToday, revenue, upcoming, complaints, revenueSeries, bookingStatus, recent] =
    await Promise.all([
      prisma.companies.findUnique({
        where: { id: companyId },
        select: { id: true, name: true, registration_number: true, is_verified: true, contact_email: true, contact_phone: true },
      }),
      prisma.buses.count({ where: { company_id: companyId } }),
      prisma.buses.count({ where: { company_id: companyId, is_active: true } }),
      prisma.company_staff.count({ where: { company_id: companyId } }),
      prisma.bookings.count({ where: bookingCompanyWhere(companyId) }),
      prisma.bookings.count({ where: { ...bookingCompanyWhere(companyId), created_at: { gte: today } } }),
      prisma.payments.aggregate({ where: { ...paymentCompanyWhere(companyId), status: 'SUCCESS' }, _sum: { amount: true } }),
      prisma.schedules.count({ where: { ...scheduleCompanyWhere(companyId), departure_time: { gte: new Date() }, status: { in: ['SCHEDULED', 'BOARDING'] } } }),
      prisma.complaints.count({ where: { ...complaintCompanyWhere(companyId), status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
      getRevenueSeries(paymentCompanyWhere(companyId), 7),
      getStatusSeries('bookings', bookingCompanyWhere(companyId), 'status', BOOKING_STATUS),
      bookingRecent(bookingCompanyWhere(companyId)),
    ]);

  return {
    company,
    stats: [
      { key: 'fleet', label: 'Fleet size', value: buses, hint: `${activeBuses} active buses`, icon: 'BusFront', tone: 'blue' },
      { key: 'staff', label: 'Employees', value: staff, hint: 'Assigned to your company', icon: 'Users', tone: 'indigo' },
      { key: 'bookings', label: 'Bookings', value: bookings, hint: `${bookingsToday} today`, icon: 'Ticket', tone: 'sky' },
      { key: 'revenue', label: 'Company revenue', value: number(revenue._sum.amount), format: 'currency', hint: 'Successful payments', icon: 'Wallet', tone: 'emerald' },
      { key: 'schedules', label: 'Upcoming trips', value: upcoming, hint: 'Scheduled or boarding', icon: 'CalendarClock', tone: 'violet' },
      { key: 'support', label: 'Open support', value: complaints, hint: 'Linked to company bookings', icon: 'Headset', tone: 'amber' },
    ],
    charts: [
      { key: 'revenue', title: 'Company revenue · last 7 days', type: 'bar', tone: 'emerald', data: revenueSeries },
      { key: 'bookings', title: 'Bookings by status', type: 'bar', tone: 'sky', data: bookingStatus },
    ],
    recentActivities: recent,
  };
}

async function summaryBookingAgent(auth) {
  const companyId = companyIdOrThrow(auth);
  const today = startOfToday();
  const [schedulesToday, bookingsToday, pendingPayments, tickets, revenueToday, bookingSeries, recent] =
    await Promise.all([
      prisma.schedules.count({ where: { ...scheduleCompanyWhere(companyId), departure_time: { gte: today } } }),
      prisma.bookings.count({ where: { ...bookingCompanyWhere(companyId), created_at: { gte: today } } }),
      prisma.payments.count({ where: { ...paymentCompanyWhere(companyId), status: 'PENDING' } }),
      prisma.booking_passengers.count({ where: ticketCompanyWhere(companyId) }),
      prisma.payments.aggregate({ where: { ...paymentCompanyWhere(companyId), status: 'SUCCESS', paid_at: { gte: today } }, _sum: { amount: true } }),
      getBookingSeries(bookingCompanyWhere(companyId), 7),
      bookingRecent(bookingCompanyWhere(companyId)),
    ]);

  return {
    stats: [
      { key: 'schedules', label: "Today's schedules", value: schedulesToday, hint: 'Departing today', icon: 'CalendarClock', tone: 'blue' },
      { key: 'bookings', label: "Today's bookings", value: bookingsToday, hint: 'Created by the agency', icon: 'Ticket', tone: 'sky' },
      { key: 'pending', label: 'Pending payments', value: pendingPayments, hint: 'Awaiting confirmation', icon: 'Clock3', tone: 'amber' },
      { key: 'tickets', label: 'Tickets issued', value: tickets, hint: 'Company ticket records', icon: 'TicketCheck', tone: 'violet' },
      { key: 'revenue', label: "Today's revenue", value: number(revenueToday._sum.amount), format: 'currency', hint: 'Successful payments', icon: 'Wallet', tone: 'emerald' },
    ],
    charts: [{ key: 'bookings', title: 'Bookings · last 7 days', type: 'bar', tone: 'sky', data: bookingSeries }],
    recentActivities: recent,
  };
}

async function summaryTicketAgent(auth) {
  const companyId = companyIdOrThrow(auth);
  const today = startOfToday();
  const [tickets, validTickets, usedToday, scansToday, schedulesToday, ticketStatus, recent] =
    await Promise.all([
      prisma.booking_passengers.count({ where: ticketCompanyWhere(companyId) }),
      prisma.booking_passengers.count({ where: { ...ticketCompanyWhere(companyId), ticket_status: 'VALID' } }),
      prisma.booking_passengers.count({ where: { ...ticketCompanyWhere(companyId), checked_in_at: { gte: today } } }),
      prisma.ticket_scan_history.count({ where: { scanned_at: { gte: today }, booking_passengers: ticketCompanyWhere(companyId) } }),
      prisma.schedules.count({ where: { ...scheduleCompanyWhere(companyId), departure_time: { gte: today } } }),
      getStatusSeries('booking_passengers', ticketCompanyWhere(companyId), 'ticket_status', TICKET_STATUS),
      prisma.ticket_scan_history.findMany({
        where: { booking_passengers: ticketCompanyWhere(companyId) },
        orderBy: { scanned_at: 'desc' },
        take: 6,
        include: {
          users: { select: { full_name: true } },
          booking_passengers: { select: { ticket_number: true, passenger_name: true } },
        },
      }),
    ]);

  return {
    stats: [
      { key: 'tickets', label: 'Company tickets', value: tickets, hint: 'All ticket records', icon: 'TicketCheck', tone: 'blue' },
      { key: 'valid', label: 'Valid tickets', value: validTickets, hint: 'Ready for boarding', icon: 'CircleCheck', tone: 'emerald' },
      { key: 'used', label: 'Boarded today', value: usedToday, hint: 'Checked-in passengers', icon: 'UserCheck', tone: 'violet' },
      { key: 'scans', label: 'Scans today', value: scansToday, hint: 'Verification attempts', icon: 'ScanLine', tone: 'sky' },
      { key: 'schedules', label: "Today's schedules", value: schedulesToday, hint: 'Departing today', icon: 'CalendarClock', tone: 'amber' },
    ],
    charts: [{ key: 'tickets', title: 'Ticket verification status', type: 'bar', tone: 'violet', data: ticketStatus }],
    recentActivities: recent.map((scan) =>
      activity(
        scan.id,
        scan.scan_result.replaceAll('_', ' ').toLowerCase(),
        `${scan.booking_passengers.ticket_number} · ${scan.booking_passengers.passenger_name} · verified by ${scan.users.full_name}`,
        scan.scanned_at,
        scan.scan_result,
        scan.scan_result === 'ACCEPTED' ? 'success' : 'danger',
      ),
    ),
  };
}

async function summaryDriver(auth) {
  const today = startOfToday();
  const driverId = BigInt(auth.userId);
  const [total, todayTrips, upcoming, completed, passengers, eventsToday, statusSeries, recent] =
    await Promise.all([
      prisma.schedules.count({ where: { driver_id: driverId } }),
      prisma.schedules.count({ where: { driver_id: driverId, departure_time: { gte: today, lt: new Date(today.getTime() + DAY_MS) } } }),
      prisma.schedules.count({ where: { driver_id: driverId, departure_time: { gte: new Date() }, status: { in: ['SCHEDULED', 'BOARDING'] } } }),
      prisma.schedules.count({ where: { driver_id: driverId, status: 'ARRIVED' } }),
      prisma.booking_passengers.count({ where: { bookings: { schedules: { driver_id: driverId } } } }),
      prisma.trip_events.count({ where: { schedules: { driver_id: driverId }, event_at: { gte: today } } }),
      getStatusSeries('schedules', { driver_id: driverId }, 'status', SCHEDULE_STATUS),
      prisma.schedules.findMany({
        where: { driver_id: driverId },
        orderBy: { departure_time: 'desc' },
        take: 6,
        include: { routes: { select: { origin_city: true, destination_city: true } }, buses: { select: { plate_number: true } } },
      }),
    ]);

  return {
    stats: [
      { key: 'assigned', label: 'Assigned trips', value: total, hint: 'All time', icon: 'Route', tone: 'blue' },
      { key: 'today', label: "Today's trips", value: todayTrips, hint: 'Departing today', icon: 'CalendarClock', tone: 'sky' },
      { key: 'upcoming', label: 'Upcoming trips', value: upcoming, hint: 'Scheduled or boarding', icon: 'Navigation', tone: 'violet' },
      { key: 'completed', label: 'Completed trips', value: completed, hint: 'Arrived safely', icon: 'CircleCheck', tone: 'emerald' },
      { key: 'passengers', label: 'Passengers', value: passengers, hint: 'On assigned trips', icon: 'Users', tone: 'amber' },
      { key: 'events', label: 'Events today', value: eventsToday, hint: 'Trip updates recorded', icon: 'Activity', tone: 'slate' },
    ],
    charts: [{ key: 'trips', title: 'Assigned trips by status', type: 'bar', tone: 'blue', data: statusSeries }],
    recentActivities: recent.map((trip) =>
      activity(
        trip.id,
        `${trip.routes.origin_city} → ${trip.routes.destination_city}`,
        `${trip.buses.plate_number} · departs ${new Date(trip.departure_time).toLocaleString('en-RW')}`,
        trip.departure_time,
        trip.status,
        trip.status === 'CANCELLED' ? 'danger' : trip.status === 'ARRIVED' ? 'success' : 'info',
      ),
    ),
  };
}

async function summaryConductor(auth) {
  const companyId = companyIdOrThrow(auth);
  const today = startOfToday();
  const [validTickets, boardedToday, schedulesToday, upcoming, ticketStatus, recentTickets] =
    await Promise.all([
      prisma.booking_passengers.count({ where: { ...ticketCompanyWhere(companyId), ticket_status: 'VALID' } }),
      prisma.booking_passengers.count({ where: { ...ticketCompanyWhere(companyId), checked_in_at: { gte: today } } }),
      prisma.schedules.count({ where: { ...scheduleCompanyWhere(companyId), departure_time: { gte: today } } }),
      prisma.schedules.count({ where: { ...scheduleCompanyWhere(companyId), departure_time: { gte: new Date() }, status: { in: ['SCHEDULED', 'BOARDING'] } } }),
      getStatusSeries('booking_passengers', ticketCompanyWhere(companyId), 'ticket_status', TICKET_STATUS),
      prisma.booking_passengers.findMany({
        where: ticketCompanyWhere(companyId),
        orderBy: { id: 'desc' },
        take: 6,
        include: { bookings: { include: { schedules: { include: { routes: { select: { origin_city: true, destination_city: true } } } } } }, seats: { select: { seat_number: true } } },
      }),
    ]);

  return {
    stats: [
      { key: 'manifest', label: 'Valid tickets', value: validTickets, hint: 'Ready for boarding', icon: 'ClipboardList', tone: 'blue' },
      { key: 'boarded', label: 'Boarded today', value: boardedToday, hint: 'Checked-in passengers', icon: 'UserCheck', tone: 'emerald' },
      { key: 'today', label: "Today's schedules", value: schedulesToday, hint: 'Company departures', icon: 'CalendarClock', tone: 'sky' },
      { key: 'upcoming', label: 'Upcoming trips', value: upcoming, hint: 'Scheduled or boarding', icon: 'Route', tone: 'violet' },
    ],
    charts: [{ key: 'tickets', title: 'Ticket status breakdown', type: 'bar', tone: 'violet', data: ticketStatus }],
    recentActivities: recentTickets.map((ticket) =>
      activity(
        ticket.id,
        ticket.ticket_number,
        `${ticket.passenger_name} · seat ${ticket.seats.seat_number} · ${ticket.bookings.schedules.routes.origin_city} → ${ticket.bookings.schedules.routes.destination_city}`,
        ticket.bookings.created_at,
        ticket.ticket_status,
        ticket.ticket_status === 'VALID' ? 'success' : 'neutral',
      ),
    ),
  };
}

async function summaryPassenger(auth) {
  const passengerId = BigInt(auth.userId);
  const today = startOfToday();
  const [totalBookings, upcomingBookings, validTickets, spent, complaints, bookingSeries, recent] =
    await Promise.all([
      prisma.bookings.count({ where: { passenger_id: passengerId } }),
      prisma.bookings.count({ where: { passenger_id: passengerId, schedules: { departure_time: { gte: new Date() } }, status: { in: ['PENDING', 'CONFIRMED'] } } }),
      prisma.booking_passengers.count({ where: { bookings: { passenger_id: passengerId }, ticket_status: 'VALID' } }),
      prisma.payments.aggregate({ where: { bookings: { passenger_id: passengerId }, status: 'SUCCESS' }, _sum: { amount: true } }),
      prisma.complaints.count({ where: { passenger_id: passengerId, status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
      getBookingSeries({ passenger_id: passengerId }, 7),
      prisma.bookings.findMany({
        where: { passenger_id: passengerId },
        orderBy: { created_at: 'desc' },
        take: 6,
        include: { schedules: { include: { routes: { select: { origin_city: true, destination_city: true } } } } },
      }),
    ]);

  return {
    stats: [
      { key: 'bookings', label: 'My bookings', value: totalBookings, hint: 'All time', icon: 'Ticket', tone: 'blue' },
      { key: 'upcoming', label: 'Upcoming journeys', value: upcomingBookings, hint: 'Pending or confirmed', icon: 'CalendarClock', tone: 'sky' },
      { key: 'tickets', label: 'Valid tickets', value: validTickets, hint: 'Ready to travel', icon: 'TicketCheck', tone: 'emerald' },
      { key: 'spent', label: 'Total spent', value: number(spent._sum.amount), format: 'currency', hint: 'Successful payments', icon: 'Wallet', tone: 'violet' },
      { key: 'support', label: 'Open requests', value: complaints, hint: 'Support conversations', icon: 'Headset', tone: 'amber' },
    ],
    charts: [{ key: 'bookings', title: 'My bookings · last 7 days', type: 'bar', tone: 'sky', data: bookingSeries }],
    recentActivities: recent.map((booking) =>
      activity(
        booking.id,
        booking.booking_ref,
        `${booking.schedules.routes.origin_city} → ${booking.schedules.routes.destination_city}`,
        booking.created_at,
        booking.status,
        booking.status === 'CANCELLED' ? 'danger' : booking.status === 'CONFIRMED' ? 'success' : 'info',
      ),
    ),
  };
}

async function summaryFinance(auth) {
  const companyId = companyIdOrThrow(auth);
  const today = startOfToday();
  const [totalRevenue, todayRevenue, pendingPayments, refundsRequested, bookings, revenueSeries, paymentMethods, refundStatus, recent] =
    await Promise.all([
      prisma.payments.aggregate({ where: { ...paymentCompanyWhere(companyId), status: 'SUCCESS' }, _sum: { amount: true } }),
      prisma.payments.aggregate({ where: { ...paymentCompanyWhere(companyId), status: 'SUCCESS', paid_at: { gte: today } }, _sum: { amount: true } }),
      prisma.payments.aggregate({ where: { ...paymentCompanyWhere(companyId), status: 'PENDING' }, _sum: { amount: true }, _count: true }),
      prisma.refunds.count({ where: { payments: { ...paymentCompanyWhere(companyId), status: 'SUCCESS' }, status: 'REQUESTED' } }),
      prisma.bookings.count({ where: bookingCompanyWhere(companyId) }),
      getRevenueSeries(paymentCompanyWhere(companyId), 7),
      prisma.payments.groupBy({ by: ['method'], where: { ...paymentCompanyWhere(companyId), status: 'SUCCESS' }, _sum: { amount: true } }),
      getStatusSeries('refunds', { payments: { ...paymentCompanyWhere(companyId) } }, 'status', REFUND_STATUS),
      prisma.payments.findMany({
        where: paymentCompanyWhere(companyId),
        orderBy: { created_at: 'desc' },
        take: 6,
        select: {
          id: true,
          transaction_ref: true,
          method: true,
          status: true,
          created_at: true,
          bookings: {
            select: {
              booking_ref: true,
              users: { select: { full_name: true } },
              schedules: {
                select: {
                  routes: { select: { origin_city: true, destination_city: true } },
                },
              },
            },
          },
        },
      }),
    ]);

  return {
    stats: [
      { key: 'revenue', label: 'Company revenue', value: number(totalRevenue._sum.amount), format: 'currency', hint: 'Successful payments', icon: 'Wallet', tone: 'emerald' },
      { key: 'today', label: "Today's revenue", value: number(todayRevenue._sum.amount), format: 'currency', hint: 'Paid today', icon: 'TrendingUp', tone: 'sky' },
      { key: 'pending', label: 'Pending payments', value: number(pendingPayments._sum.amount), format: 'currency', hint: `${pendingPayments._count} awaiting confirmation`, icon: 'Clock3', tone: 'amber' },
      { key: 'refunds', label: 'Refund requests', value: refundsRequested, hint: 'Awaiting review', icon: 'RotateCcw', tone: 'rose' },
      { key: 'bookings', label: 'Company bookings', value: bookings, hint: 'Financial context', icon: 'Ticket', tone: 'violet' },
    ],
    charts: [
      { key: 'revenue', title: 'Revenue · last 7 days', type: 'bar', tone: 'emerald', data: revenueSeries },
      { key: 'methods', title: 'Revenue by payment method', type: 'bar', tone: 'sky', data: paymentMethods.map((row) => ({ label: row.method.replaceAll('_', ' '), value: number(row._sum.amount) })) },
      { key: 'refunds', title: 'Refund status', type: 'bar', tone: 'amber', data: refundStatus },
    ],
    recentActivities: recent.map((payment) =>
      activity(
        payment.id,
        payment.transaction_ref,
        `${payment.bookings.users.full_name} · ${payment.bookings.schedules.routes.origin_city} → ${payment.bookings.schedules.routes.destination_city} · ${payment.method}`,
        payment.created_at,
        payment.status,
        payment.status === 'SUCCESS' ? 'success' : payment.status === 'FAILED' ? 'danger' : 'info',
      ),
    ),
  };
}

async function summarySupport(auth) {
  const today = startOfToday();
  const [open, inProgress, resolved, total, mine, statusSeries, recent] = await Promise.all([
    prisma.complaints.count({ where: { status: 'OPEN' } }),
    prisma.complaints.count({ where: { status: 'IN_PROGRESS' } }),
    prisma.complaints.count({ where: { status: 'RESOLVED' } }),
    prisma.complaints.count(),
    prisma.complaints.count({ where: { assigned_to: BigInt(auth.userId), status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
    getStatusSeries('complaints', {}, 'status', COMPLAINT_STATUS),
    prisma.complaints.findMany({
      orderBy: { created_at: 'desc' },
      take: 6,
      include: {
        users_complaints_passenger_idTousers: { select: { full_name: true } },
        users_complaints_assigned_toTousers: { select: { full_name: true } },
      },
    }),
  ]);

  return {
    stats: [
      { key: 'open', label: 'Open requests', value: open, hint: 'Awaiting first response', icon: 'Inbox', tone: 'amber' },
      { key: 'progress', label: 'In progress', value: inProgress, hint: 'Being handled', icon: 'LoaderCircle', tone: 'sky' },
      { key: 'resolved', label: 'Resolved', value: resolved, hint: 'Completed conversations', icon: 'CircleCheck', tone: 'emerald' },
      { key: 'total', label: 'Total requests', value: total, hint: 'All support records', icon: 'Headset', tone: 'blue' },
      { key: 'mine', label: 'Assigned to me', value: mine, hint: 'Your active queue', icon: 'UserCheck', tone: 'violet' },
    ],
    charts: [{ key: 'requests', title: 'Support requests by status', type: 'bar', tone: 'amber', data: statusSeries }],
    recentActivities: recent.map((complaint) =>
      activity(
        complaint.id,
        complaint.subject,
        `${complaint.users_complaints_passenger_idTousers.full_name}${
          complaint.users_complaints_assigned_toTousers
            ? ` · assigned to ${complaint.users_complaints_assigned_toTousers.full_name}`
            : ' · unassigned'
        }`,
        complaint.created_at,
        complaint.status,
        complaint.status === 'RESOLVED' || complaint.status === 'CLOSED' ? 'success' : 'amber',
      ),
    ),
  };
}

async function summaryAuditor(auth) {
  const today = startOfToday();
  const [totalAudits, todayAudits, highSeverity, failedLogins, activeUsers, auditSeries, actionCounts, recent] =
    await Promise.all([
      prisma.audit_logs.count(),
      prisma.audit_logs.count({ where: { created_at: { gte: today } } }),
      prisma.security_events.count({ where: { severity: { in: ['HIGH', 'CRITICAL'] }, created_at: { gte: startOfDaysAgo(30) } } }),
      prisma.login_attempts.count({ where: { succeeded: false, attempted_at: { gte: today } } }),
      prisma.users.count({ where: { is_active: true } }),
      getAuditSeries(7),
      prisma.audit_logs.groupBy({ by: ['action'], _count: { _all: true } }),
      auditRecent(auth, 8),
    ]);

  return {
    stats: [
      { key: 'audits', label: 'Audit records', value: totalAudits, hint: `${todayAudits} today`, icon: 'ScrollText', tone: 'blue' },
      { key: 'security', label: 'High severity events', value: highSeverity, hint: 'Last 30 days', icon: 'ShieldAlert', tone: 'rose' },
      { key: 'failed', label: 'Failed logins today', value: failedLogins, hint: 'Authentication failures', icon: 'LockKeyhole', tone: 'amber' },
      { key: 'users', label: 'Active users', value: activeUsers, hint: 'Platform-wide', icon: 'Users', tone: 'emerald' },
    ],
    charts: [
      { key: 'activity', title: 'Audit activity · last 7 days', type: 'bar', tone: 'indigo', data: auditSeries },
      { key: 'actions', title: 'Most recorded actions', type: 'bar', tone: 'slate', data: [...actionCounts].sort((a, b) => b._count._all - a._count._all).slice(0, 6).map((row) => ({ label: row.action.replaceAll('_', ' '), value: row._count._all })) },
    ],
    recentActivities: recent,
  };
}

async function getAuditSeries(days) {
  const logs = await prisma.audit_logs.findMany({
    where: { created_at: { gte: startOfDaysAgo(days) } },
    select: { created_at: true },
  });

  const buckets = new Map();
  for (let index = 0; index < days; index += 1) {
    const date = new Date(startOfDaysAgo(days));
    date.setDate(date.getDate() + index);
    buckets.set(isoDate(date), 0);
  }

  for (const log of logs) {
    const key = isoDate(log.created_at);
    if (buckets.has(key)) buckets.set(key, buckets.get(key) + 1);
  }

  return [...buckets.entries()].map(([date, value]) => ({ label: shortDate(date), value }));
}

export async function getDashboardSummary(auth) {
  let result;

  switch (auth.roleKey) {
    case 'SUPER_ADMIN':
      result = await summarySuperAdmin(auth);
      break;
    case 'ADMIN':
      result = await summaryAdmin(auth);
      break;
    case 'TRANSPORT_COMPANY_OWNER':
    case 'COMPANY_MANAGER':
      result = await summaryCompany(auth);
      break;
    case 'BOOKING_AGENT':
      result = await summaryBookingAgent(auth);
      break;
    case 'TICKET_AGENT':
      result = await summaryTicketAgent(auth);
      break;
    case 'DRIVER':
      result = await summaryDriver(auth);
      break;
    case 'CONDUCTOR':
      result = await summaryConductor(auth);
      break;
    case 'PASSENGER':
      result = await summaryPassenger(auth);
      break;
    case 'FINANCE_OFFICER':
      result = await summaryFinance(auth);
      break;
    case 'CUSTOMER_SUPPORT':
      result = await summarySupport(auth);
      break;
    case 'SYSTEM_AUDITOR':
      result = await summaryAuditor(auth);
      break;
    default:
      throw new AppError('No dashboard is configured for this role', 403);
  }

  const notifications = await getNotifications(auth.userId);

  return {
    ...baseSummary(auth),
    ...result,
    notifications,
    generatedAt: new Date().toISOString(),
  };
}

function mapUser(user) {
  const staff = user.company_staff?.[0];
  return {
    id: number(user.id),
    fullName: user.full_name,
    email: user.email,
    phone: user.phone,
    isActive: user.is_active,
    role: user.roles?.name || null,
    company: staff?.companies?.name || null,
    companyId: staff?.company_id ? number(staff.company_id) : null,
    position: staff?.position || null,
    createdAt: user.created_at,
  };
}

async function listUsers(auth, query, paging) {
  if (!['SUPER_ADMIN', 'ADMIN', 'TRANSPORT_COMPANY_OWNER', 'COMPANY_MANAGER'].includes(auth.roleKey)) {
    throw new AppError('You do not have permission to read users', 403);
  }

  const conditions = [];
  if (query.search) {
    conditions.push({
      OR: [
        { full_name: { contains: query.search } },
        { email: { contains: query.search } },
        { phone: { contains: query.search } },
      ],
    });
  }
  if (query.status) {
    conditions.push({ is_active: query.status === 'active' });
  }
  if (query.role) {
    conditions.push({ roles: { name: query.role } });
  }

  if (['TRANSPORT_COMPANY_OWNER', 'COMPANY_MANAGER'].includes(auth.roleKey)) {
    const companyId = companyIdOrThrow(auth);
    conditions.push({
      OR: [
        { company_staff: { some: { company_id: companyId } } },
        { user_roles: { some: { company_id: companyId } } },
      ],
    });
  }

  const where = conditions.length > 0 ? { AND: conditions } : {};
  const [total, users] = await Promise.all([
    prisma.users.count({ where }),
    prisma.users.findMany({
      where,
      orderBy: { created_at: 'desc' },
      skip: paging.skip,
      take: paging.limit,
      include: {
        roles: { select: { name: true } },
        company_staff: {
          take: 1,
          include: { companies: { select: { name: true } } },
          orderBy: { id: 'asc' },
        },
      },
    }),
  ]);

  return { items: users.map(mapUser), pagination: buildPagination(total, paging.page, paging.limit) };
}

async function listCompanies(auth, query, paging) {
  if (!['SUPER_ADMIN', 'ADMIN', 'TRANSPORT_COMPANY_OWNER', 'COMPANY_MANAGER'].includes(auth.roleKey)) {
    throw new AppError('You do not have permission to read companies', 403);
  }

  const conditions = [];
  if (query.search) {
    conditions.push({
      OR: [
        { name: { contains: query.search } },
        { registration_number: { contains: query.search } },
        { contact_email: { contains: query.search } },
      ],
    });
  }
  if (query.status === 'verified') conditions.push({ is_verified: true });
  if (query.status === 'pending') conditions.push({ is_verified: false });

  if (['TRANSPORT_COMPANY_OWNER', 'COMPANY_MANAGER'].includes(auth.roleKey)) {
    conditions.push({ id: companyIdOrThrow(auth) });
  }

  const where = conditions.length > 0 ? { AND: conditions } : {};
  const [total, companies] = await Promise.all([
    prisma.companies.count({ where }),
    prisma.companies.findMany({
      where,
      orderBy: { created_at: 'desc' },
      skip: paging.skip,
      take: paging.limit,
      select: {
        id: true,
        name: true,
        registration_number: true,
        contact_email: true,
        contact_phone: true,
        address: true,
        is_verified: true,
        verified_at: true,
        created_at: true,
        _count: { select: { buses: true, company_staff: true, routes: true } },
      },
    }),
  ]);

  return {
    items: companies.map((company) => ({
      id: number(company.id),
      name: company.name,
      registrationNumber: company.registration_number,
      contactEmail: company.contact_email,
      contactPhone: company.contact_phone,
      address: company.address,
      isVerified: company.is_verified,
      verifiedAt: company.verified_at,
      createdAt: company.created_at,
      buses: company._count.buses,
      staff: company._count.company_staff,
      routes: company._count.routes,
    })),
    pagination: buildPagination(total, paging.page, paging.limit),
  };
}

async function listBookings(auth, query, paging) {
  let where = {};
  if (auth.roleKey === 'PASSENGER') {
    where = { passenger_id: BigInt(auth.userId) };
  } else if (['TRANSPORT_COMPANY_OWNER', 'COMPANY_MANAGER', 'BOOKING_AGENT', 'TICKET_AGENT', 'FINANCE_OFFICER'].includes(auth.roleKey)) {
    where = bookingCompanyWhere(companyIdOrThrow(auth));
  } else if (['SUPER_ADMIN', 'ADMIN', 'CUSTOMER_SUPPORT'].includes(auth.roleKey)) {
    where = {};
  } else {
    throw new AppError('You do not have permission to read bookings', 403);
  }

  const conditions = [where];
  if (query.search) {
    conditions.push({
      OR: [
        { booking_ref: { contains: query.search } },
        { users: { full_name: { contains: query.search } } },
        { users: { email: { contains: query.search } } },
      ],
    });
  }
  const status = safeStatus(query.status, BOOKING_STATUS);
  if (status) conditions.push({ status });

  const finalWhere = { AND: conditions };
  const [total, bookings] = await Promise.all([
    prisma.bookings.count({ where: finalWhere }),
    prisma.bookings.findMany({
      where: finalWhere,
      orderBy: { created_at: 'desc' },
      skip: paging.skip,
      take: paging.limit,
      include: {
        users: { select: { full_name: true, email: true, phone: true } },
        schedules: {
          include: {
            routes: { select: { origin_city: true, destination_city: true, company_id: true } },
            buses: { select: { plate_number: true } },
          },
        },
        _count: { select: { booking_passengers: true, payments: true } },
      },
    }),
  ]);

  return {
    items: bookings.map((booking) => ({
      id: number(booking.id),
      bookingRef: booking.booking_ref,
      status: booking.status,
      totalAmount: number(booking.total_amount),
      passenger: booking.users.full_name,
      passengerEmail: booking.users.email,
      passengerPhone: booking.users.phone,
      route: `${booking.schedules.routes.origin_city} → ${booking.schedules.routes.destination_city}`,
      companyId: number(booking.schedules.routes.company_id),
      bus: booking.schedules.buses.plate_number,
      departureTime: booking.schedules.departure_time,
      tickets: booking._count.booking_passengers,
      payments: booking._count.payments,
      createdAt: booking.created_at,
    })),
    pagination: buildPagination(total, paging.page, paging.limit),
  };
}

async function listSchedules(auth, query, paging) {
  const conditions = [];
  if (auth.roleKey === 'DRIVER') {
    conditions.push({ driver_id: BigInt(auth.userId) });
  } else if (auth.roleKey === 'PASSENGER') {
    conditions.push({ status: { in: ['SCHEDULED', 'BOARDING'] } });
  } else if (['SUPER_ADMIN', 'ADMIN'].includes(auth.roleKey)) {
    conditions.push({});
  } else if (['TRANSPORT_COMPANY_OWNER', 'COMPANY_MANAGER', 'BOOKING_AGENT', 'TICKET_AGENT', 'CONDUCTOR', 'FINANCE_OFFICER'].includes(auth.roleKey)) {
    conditions.push(scheduleCompanyWhere(companyIdOrThrow(auth)));
  } else {
    throw new AppError('You do not have permission to read schedules', 403);
  }

  if (query.search) {
    conditions.push({
      OR: [
        { routes: { origin_city: { contains: query.search } } },
        { routes: { destination_city: { contains: query.search } } },
        { buses: { plate_number: { contains: query.search } } },
      ],
    });
  }
  const status = safeStatus(query.status, SCHEDULE_STATUS);
  if (status) conditions.push({ status });
  if (query.date) {
    const start = new Date(query.date);
    if (!Number.isNaN(start.getTime())) {
      const end = new Date(start.getTime() + DAY_MS);
      conditions.push({ departure_time: { gte: start, lt: end } });
    }
  }

  const where = { AND: conditions };
  const [total, schedules] = await Promise.all([
    prisma.schedules.count({ where }),
    prisma.schedules.findMany({
      where,
      orderBy: { departure_time: 'asc' },
      skip: paging.skip,
      take: paging.limit,
      include: {
        routes: { include: { companies: { select: { name: true } } } },
        buses: { select: { plate_number: true, capacity: true } },
        users: { select: { full_name: true } },
        _count: { select: { bookings: true } },
      },
    }),
  ]);

  return {
    items: schedules.map((schedule) => ({
      id: number(schedule.id),
      route: `${schedule.routes.origin_city} → ${schedule.routes.destination_city}`,
      company: schedule.routes.companies.name,
      bus: schedule.buses.plate_number,
      capacity: schedule.buses.capacity,
      driver: schedule.users.full_name,
      departureTime: schedule.departure_time,
      arrivalTime: schedule.arrival_time,
      basePrice: number(schedule.base_price),
      vipPrice: number(schedule.vip_price),
      status: schedule.status,
      bookings: schedule._count.bookings,
    })),
    pagination: buildPagination(total, paging.page, paging.limit),
  };
}

async function listBuses(auth, query, paging) {
  const conditions = [];
  if (['SUPER_ADMIN', 'ADMIN'].includes(auth.roleKey)) {
    // global
  } else if (['TRANSPORT_COMPANY_OWNER', 'COMPANY_MANAGER'].includes(auth.roleKey)) {
    conditions.push({ company_id: companyIdOrThrow(auth) });
  } else {
    throw new AppError('You do not have permission to read fleet records', 403);
  }

  if (query.search) {
    conditions.push({
      OR: [
        { plate_number: { contains: query.search } },
        { model: { contains: query.search } },
        { manufacturer: { contains: query.search } },
        { bus_type: { contains: query.search } },
        { companies: { name: { contains: query.search } } },
      ],
    });
  }

  const status = String(query.status || '').trim().toUpperCase();
  if (['ACTIVE', 'INACTIVE', 'MAINTENANCE'].includes(status)) {
    conditions.push({ operational_status: status });
  } else if (['PENDING', 'VERIFIED', 'REJECTED'].includes(status)) {
    conditions.push({ verification_status: status });
  }

  const where = conditions.length > 0 ? { AND: conditions } : {};
  const [total, buses] = await Promise.all([
    prisma.buses.count({ where }),
    prisma.buses.findMany({
      where,
      orderBy: { created_at: 'desc' },
      skip: paging.skip,
      take: paging.limit,
      include: {
        companies: { select: { name: true, is_verified: true } },
        _count: { select: { schedules: true, seats: true } },
      },
    }),
  ]);

  return {
    items: buses.map((bus) => ({
      id: number(bus.id),
      companyId: number(bus.company_id),
      plateNumber: bus.plate_number,
      manufacturer: bus.manufacturer,
      model: bus.model,
      busType: bus.bus_type,
      manufacturingYear: bus.manufacturing_year,
      description: bus.description,
      photoUrl: bus.photo_url,
      documentUrl: bus.document_url,
      capacity: bus.capacity,
      company: bus.companies.name,
      companyVerified: bus.companies.is_verified,
      isActive: bus.is_active,
      isVerified: bus.is_verified,
      verificationStatus: bus.verification_status,
      verificationNotes: bus.verification_notes,
      operationalStatus: bus.operational_status,
      schedules: bus._count.schedules,
      seats: bus._count.seats,
      verifiedAt: bus.verified_at,
      createdAt: bus.created_at,
      updatedAt: bus.updated_at,
    })),
    pagination: buildPagination(total, paging.page, paging.limit),
  };
}

async function listRoutes(auth, query, paging) {
  const conditions = [];
  if (auth.roleKey === 'PASSENGER') {
    conditions.push({ is_active: true });
  } else if (['SUPER_ADMIN', 'ADMIN'].includes(auth.roleKey)) {
    // global
  } else if (['TRANSPORT_COMPANY_OWNER', 'COMPANY_MANAGER', 'BOOKING_AGENT'].includes(auth.roleKey)) {
    conditions.push({ company_id: companyIdOrThrow(auth) });
  } else {
    conditions.push({ is_active: true });
  }

  if (query.search) {
    conditions.push({
      OR: [
        { origin_city: { contains: query.search } },
        { destination_city: { contains: query.search } },
        { companies: { name: { contains: query.search } } },
      ],
    });
  }

  const where = { AND: conditions };
  const [total, routes] = await Promise.all([
    prisma.routes.count({ where }),
    prisma.routes.findMany({
      where,
      orderBy: { created_at: 'desc' },
      skip: paging.skip,
      take: paging.limit,
      include: {
        companies: { select: { name: true } },
        _count: { select: { schedules: true, route_stops: true } },
      },
    }),
  ]);

  return {
    items: routes.map((route) => ({
      id: number(route.id),
      origin: route.origin_city,
      destination: route.destination_city,
      distanceKm: number(route.distance_km),
      durationMinutes: route.estimated_duration_minutes,
      company: route.companies.name,
      isActive: route.is_active,
      schedules: route._count.schedules,
      stops: route._count.route_stops,
    })),
    pagination: buildPagination(total, paging.page, paging.limit),
  };
}

async function listPayments(auth, query, paging) {
  const conditions = [];
  if (auth.roleKey === 'PASSENGER') {
    conditions.push({ bookings: { passenger_id: BigInt(auth.userId) } });
  } else if (['TRANSPORT_COMPANY_OWNER', 'COMPANY_MANAGER', 'BOOKING_AGENT', 'FINANCE_OFFICER'].includes(auth.roleKey)) {
    conditions.push(paymentCompanyWhere(companyIdOrThrow(auth)));
  } else if (['SUPER_ADMIN', 'ADMIN'].includes(auth.roleKey)) {
    // global
  } else {
    throw new AppError('You do not have permission to read payments', 403);
  }

  if (query.search) {
    conditions.push({
      OR: [
        { transaction_ref: { contains: query.search } },
        { bookings: { booking_ref: { contains: query.search } } },
      ],
    });
  }
  const status = safeStatus(query.status, ['PENDING', 'SUCCESS', 'FAILED', 'REFUNDED']);
  if (status) conditions.push({ status });

  const where = conditions.length > 0 ? { AND: conditions } : {};
  const [total, payments] = await Promise.all([
    prisma.payments.count({ where }),
    prisma.payments.findMany({
      where,
      orderBy: { created_at: 'desc' },
      skip: paging.skip,
      take: paging.limit,
      include: {
        bookings: {
          include: {
            users: { select: { full_name: true } },
            schedules: { include: { routes: { select: { origin_city: true, destination_city: true } } } },
          },
        },
      },
    }),
  ]);

  return {
    items: payments.map((payment) => ({
      id: number(payment.id),
      transactionRef: payment.transaction_ref,
      amount: number(payment.amount),
      method: payment.method,
      provider: payment.provider || null,
      status: payment.status,
      bookingRef: payment.bookings.booking_ref,
      passenger: payment.bookings.users.full_name,
      route: `${payment.bookings.schedules.routes.origin_city} → ${payment.bookings.schedules.routes.destination_city}`,
      paidAt: payment.paid_at,
      createdAt: payment.created_at,
    })),
    pagination: buildPagination(total, paging.page, paging.limit),
  };
}

async function listRefunds(auth, query, paging) {
  const conditions = [];
  if (['TRANSPORT_COMPANY_OWNER', 'COMPANY_MANAGER', 'FINANCE_OFFICER'].includes(auth.roleKey)) {
    conditions.push({ payments: { ...paymentCompanyWhere(companyIdOrThrow(auth)), status: 'SUCCESS' } });
  } else if (['SUPER_ADMIN', 'ADMIN'].includes(auth.roleKey)) {
    // global
  } else {
    throw new AppError('You do not have permission to read refunds', 403);
  }

  if (query.search) {
    conditions.push({
      OR: [
        { reason: { contains: query.search } },
        { payments: { transaction_ref: { contains: query.search } } },
      ],
    });
  }
  const status = safeStatus(query.status, REFUND_STATUS);
  if (status) conditions.push({ status });

  const where = conditions.length > 0 ? { AND: conditions } : {};
  const [total, refunds] = await Promise.all([
    prisma.refunds.count({ where }),
    prisma.refunds.findMany({
      where,
      orderBy: { created_at: 'desc' },
      skip: paging.skip,
      take: paging.limit,
      include: {
        payments: {
          include: {
            bookings: {
              include: {
                users: { select: { full_name: true } },
                schedules: { include: { routes: { select: { origin_city: true, destination_city: true } } } },
              },
            },
          },
        },
        users: { select: { full_name: true } },
      },
    }),
  ]);

  return {
    items: refunds.map((refund) => ({
      id: number(refund.id),
      amount: number(refund.amount),
      reason: refund.reason,
      status: refund.status,
      passenger: refund.payments.bookings.users.full_name,
      route: `${refund.payments.bookings.schedules.routes.origin_city} → ${refund.payments.bookings.schedules.routes.destination_city}`,
      transactionRef: refund.payments.transaction_ref,
      processedBy: refund.users?.full_name || null,
      processedAt: refund.processed_at,
      createdAt: refund.created_at,
    })),
    pagination: buildPagination(total, paging.page, paging.limit),
  };
}

async function listComplaints(auth, query, paging) {
  const conditions = [];
  if (auth.roleKey === 'PASSENGER') {
    conditions.push({ passenger_id: BigInt(auth.userId) });
  } else if (auth.roleKey === 'CUSTOMER_SUPPORT' || ['SUPER_ADMIN', 'ADMIN'].includes(auth.roleKey)) {
    // global
  } else if (['TRANSPORT_COMPANY_OWNER', 'COMPANY_MANAGER'].includes(auth.roleKey)) {
    conditions.push(complaintCompanyWhere(companyIdOrThrow(auth)));
  } else {
    throw new AppError('You do not have permission to read support requests', 403);
  }

  if (query.search) {
    conditions.push({
      OR: [
        { subject: { contains: query.search } },
        { users_complaints_passenger_idTousers: { full_name: { contains: query.search } } },
      ],
    });
  }
  const status = safeStatus(query.status, COMPLAINT_STATUS);
  if (status) conditions.push({ status });

  const where = conditions.length > 0 ? { AND: conditions } : {};
  const [total, complaints] = await Promise.all([
    prisma.complaints.count({ where }),
    prisma.complaints.findMany({
      where,
      orderBy: { created_at: 'desc' },
      skip: paging.skip,
      take: paging.limit,
      include: {
        users_complaints_passenger_idTousers: { select: { full_name: true, email: true } },
        users_complaints_assigned_toTousers: { select: { full_name: true } },
        bookings: { select: { booking_ref: true } },
        _count: { select: { support_messages: true } },
      },
    }),
  ]);

  return {
    items: complaints.map((complaint) => ({
      id: number(complaint.id),
      subject: complaint.subject,
      description: complaint.description,
      status: complaint.status,
      passenger: complaint.users_complaints_passenger_idTousers.full_name,
      passengerEmail: complaint.users_complaints_passenger_idTousers.email,
      assignedTo: complaint.users_complaints_assigned_toTousers?.full_name || null,
      bookingRef: complaint.bookings?.booking_ref || null,
      messages: complaint._count.support_messages,
      createdAt: complaint.created_at,
      resolvedAt: complaint.resolved_at,
    })),
    pagination: buildPagination(total, paging.page, paging.limit),
  };
}

async function listAuditLogs(auth, query, paging) {
  if (!['SUPER_ADMIN', 'ADMIN', 'SYSTEM_AUDITOR'].includes(auth.roleKey)) {
    throw new AppError('You do not have permission to read audit logs', 403);
  }

  const conditions = [];
  if (query.search) {
    conditions.push({
      OR: [
        { action: { contains: query.search } },
        { entity_type: { contains: query.search } },
        { users: { full_name: { contains: query.search } } },
      ],
    });
  }
  if (query.action) conditions.push({ action: { contains: query.action } });
  if (query.entityType) conditions.push({ entity_type: query.entityType });

  const where = conditions.length > 0 ? { AND: conditions } : {};
  const [total, logs] = await Promise.all([
    prisma.audit_logs.count({ where }),
    prisma.audit_logs.findMany({
      where,
      orderBy: { created_at: 'desc' },
      skip: paging.skip,
      take: paging.limit,
      include: { users: { select: { full_name: true, email: true } } },
    }),
  ]);

  return {
    items: logs.map((log) => ({
      id: number(log.id),
      action: log.action,
      entityType: log.entity_type,
      entityId: log.entity_id ? number(log.entity_id) : null,
      actor: log.users?.full_name || 'System',
      actorEmail: log.users?.email || null,
      ipAddress: log.ip_address,
      userAgent: log.user_agent,
      details: log.details,
      createdAt: log.created_at,
    })),
    pagination: buildPagination(total, paging.page, paging.limit),
  };
}

async function listTickets(auth, query, paging) {
  const conditions = [];
  if (auth.roleKey === 'PASSENGER') {
    conditions.push({ bookings: { passenger_id: BigInt(auth.userId) } });
  } else if (['TRANSPORT_COMPANY_OWNER', 'COMPANY_MANAGER', 'BOOKING_AGENT', 'TICKET_AGENT', 'CONDUCTOR'].includes(auth.roleKey)) {
    conditions.push(ticketCompanyWhere(companyIdOrThrow(auth)));
  } else if (['SUPER_ADMIN', 'ADMIN'].includes(auth.roleKey)) {
    // global
  } else if (auth.roleKey === 'DRIVER') {
    conditions.push({ bookings: { schedules: { driver_id: BigInt(auth.userId) } } });
  } else {
    throw new AppError('You do not have permission to read tickets', 403);
  }

  if (query.search) {
    conditions.push({
      OR: [
        { ticket_number: { contains: query.search } },
        { passenger_name: { contains: query.search } },
        { bookings: { booking_ref: { contains: query.search } } },
      ],
    });
  }
  const status = safeStatus(query.status, TICKET_STATUS);
  if (status) conditions.push({ ticket_status: status });
  if (query.scheduleId) {
    const scheduleId = Number.parseInt(query.scheduleId, 10);
    if (Number.isFinite(scheduleId)) conditions.push({ schedule_id: BigInt(scheduleId) });
  }

  const where = conditions.length > 0 ? { AND: conditions } : {};
  const [total, tickets] = await Promise.all([
    prisma.booking_passengers.count({ where }),
    prisma.booking_passengers.findMany({
      where,
      orderBy: { id: 'desc' },
      skip: paging.skip,
      take: paging.limit,
      include: {
        seats: { select: { seat_number: true, seat_type: true } },
        bookings: {
          include: {
            schedules: {
              include: {
                routes: { select: { origin_city: true, destination_city: true, company_id: true } },
                buses: { select: { plate_number: true } },
              },
            },
          },
        },
      },
    }),
  ]);

  return {
    items: tickets.map((ticket) => ({
      id: number(ticket.id),
      ticketNumber: ticket.ticket_number,
      passengerName: ticket.passenger_name,
      passengerPhone: ticket.passenger_phone,
      status: ticket.ticket_status,
      seat: ticket.seats.seat_number,
      seatType: ticket.seats.seat_type,
      bookingRef: ticket.bookings.booking_ref,
      scheduleId: number(ticket.schedule_id),
      route: `${ticket.bookings.schedules.routes.origin_city} → ${ticket.bookings.schedules.routes.destination_city}`,
      companyId: number(ticket.bookings.schedules.routes.company_id),
      bus: ticket.bookings.schedules.buses.plate_number,
      departureTime: ticket.bookings.schedules.departure_time,
      checkedInAt: ticket.checked_in_at,
      firstScannedAt: ticket.first_scanned_at,
    })),
    pagination: buildPagination(total, paging.page, paging.limit),
  };
}

async function listTrips(auth, query, paging) {
  const conditions = [];
  if (auth.roleKey === 'DRIVER') {
    conditions.push({ driver_id: BigInt(auth.userId) });
  } else if (['TRANSPORT_COMPANY_OWNER', 'COMPANY_MANAGER', 'CONDUCTOR'].includes(auth.roleKey)) {
    conditions.push(scheduleCompanyWhere(companyIdOrThrow(auth)));
  } else if (['SUPER_ADMIN', 'ADMIN'].includes(auth.roleKey)) {
    // global
  } else {
    throw new AppError('You do not have permission to read trips', 403);
  }

  if (query.search) {
    conditions.push({
      OR: [
        { routes: { origin_city: { contains: query.search } } },
        { routes: { destination_city: { contains: query.search } } },
        { buses: { plate_number: { contains: query.search } } },
      ],
    });
  }
  const status = safeStatus(query.status, SCHEDULE_STATUS);
  if (status) conditions.push({ status });

  const where = conditions.length > 0 ? { AND: conditions } : {};
  const [total, schedules] = await Promise.all([
    prisma.schedules.count({ where }),
    prisma.schedules.findMany({
      where,
      orderBy: { departure_time: 'desc' },
      skip: paging.skip,
      take: paging.limit,
      include: {
        routes: { select: { origin_city: true, destination_city: true } },
        buses: { select: { plate_number: true, capacity: true } },
        users: { select: { full_name: true } },
        _count: { select: { bookings: true, trip_events: true } },
      },
    }),
  ]);

  return {
    items: schedules.map((schedule) => ({
      id: number(schedule.id),
      route: `${schedule.routes.origin_city} → ${schedule.routes.destination_city}`,
      bus: schedule.buses.plate_number,
      capacity: schedule.buses.capacity,
      driver: schedule.users.full_name,
      departureTime: schedule.departure_time,
      arrivalTime: schedule.arrival_time,
      status: schedule.status,
      bookings: schedule._count.bookings,
      events: schedule._count.trip_events,
    })),
    pagination: buildPagination(total, paging.page, paging.limit),
  };
}

async function listSecurityEvents(auth, query, paging) {
  if (!['SUPER_ADMIN', 'ADMIN', 'SYSTEM_AUDITOR'].includes(auth.roleKey)) {
    throw new AppError('You do not have permission to read security events', 403);
  }

  const conditions = [];
  if (query.search) {
    conditions.push({ event_type: { contains: query.search } });
  }
  if (query.status) conditions.push({ severity: String(query.status).toUpperCase() });

  const where = conditions.length > 0 ? { AND: conditions } : {};
  const [total, events] = await Promise.all([
    prisma.security_events.count({ where }),
    prisma.security_events.findMany({
      where,
      orderBy: { created_at: 'desc' },
      skip: paging.skip,
      take: paging.limit,
      include: { users: { select: { full_name: true, email: true } } },
    }),
  ]);

  return {
    items: events.map((event) => ({
      id: number(event.id),
      eventType: event.event_type,
      severity: event.severity,
      actor: event.users?.full_name || 'System',
      details: event.details,
      createdAt: event.created_at,
    })),
    pagination: buildPagination(total, paging.page, paging.limit),
  };
}

async function listReports(auth) {
  if (!can(auth, 'reports.read')) {
    throw new AppError('You do not have permission to read reports', 403);
  }

  if (['SUPER_ADMIN', 'ADMIN', 'SYSTEM_AUDITOR'].includes(auth.roleKey)) {
    const [actionCounts, statusCounts, recent] = await Promise.all([
      prisma.audit_logs.groupBy({ by: ['action'], _count: { _all: true } }),
      prisma.security_events.groupBy({ by: ['severity'], _count: { _all: true } }),
      prisma.audit_logs.findMany({ orderBy: { created_at: 'desc' }, take: 50, select: { created_at: true } }),
    ]);

    return {
      items: [...actionCounts]
        .sort((a, b) => b._count._all - a._count._all)
        .slice(0, 20)
        .map((row) => ({
          metric: row.action,
          value: row._count._all,
          category: 'audit action',
        })),
      summary: {
        security: statusCounts.map((row) => ({ label: row.severity, value: row._count._all })),
        records: recent.length,
        generatedAt: new Date().toISOString(),
      },
      pagination: buildPagination(actionCounts.length, 1, actionCounts.length || 1),
    };
  }

  if (auth.roleKey === 'CUSTOMER_SUPPORT') {
    const statuses = await getStatusSeries('complaints', {}, 'status', COMPLAINT_STATUS);
    return {
      items: statuses.map((row) => ({ metric: row.label, value: row.value, category: 'support request' })),
      summary: { total: statuses.reduce((sum, row) => sum + row.value, 0) },
      pagination: buildPagination(statuses.length, 1, statuses.length || 1),
    };
  }

  if (!auth.companyId) {
    throw new AppError('A company context is required for this report', 403);
  }

  const companyId = companyIdOrThrow(auth);
  const [payments, refunds, bookings] = await Promise.all([
    prisma.payments.findMany({
      where: { ...paymentCompanyWhere(companyId), status: 'SUCCESS' },
      take: 5000,
      select: {
        amount: true,
        paid_at: true,
        method: true,
        bookings: { select: { schedules: { select: { routes: { select: { origin_city: true, destination_city: true } } } } } },
      },
    }),
    prisma.refunds.groupBy({ by: ['status'], where: { payments: paymentCompanyWhere(companyId) }, _count: { _all: true }, _sum: { amount: true } }),
    prisma.bookings.groupBy({ by: ['status'], where: bookingCompanyWhere(companyId), _count: { _all: true }, _sum: { total_amount: true } }),
  ]);

  const byRoute = new Map();
  const byMethod = new Map();

  for (const payment of payments) {
    const route = payment.bookings.schedules.routes;
    const routeKey = `${route.origin_city} → ${route.destination_city}`;
    const current = byRoute.get(routeKey) || { revenue: 0, payments: 0 };
    current.revenue += number(payment.amount);
    current.payments += 1;
    byRoute.set(routeKey, current);

    byMethod.set(payment.method, (byMethod.get(payment.method) || 0) + number(payment.amount));
  }

  const revenue = payments.reduce((sum, payment) => sum + number(payment.amount), 0);

  return {
    items: [...byRoute.entries()]
      .map(([route, value]) => ({ metric: route, value: Math.round(value.revenue), payments: value.payments, category: 'route revenue' }))
      .sort((a, b) => b.value - a.value),
    summary: {
      revenue: Math.round(revenue),
      payments: payments.length,
      methods: [...byMethod.entries()].map(([label, value]) => ({ label, value: Math.round(value) })),
      refunds: refunds.map((row) => ({ status: row.status, count: row._count._all, amount: number(row._sum.amount) })),
      bookings: bookings.map((row) => ({ status: row.status, count: row._count._all, amount: number(row._sum.total_amount) })),
      generatedAt: new Date().toISOString(),
    },
    pagination: buildPagination(byRoute.size, 1, byRoute.size || 1),
  };
}

async function listSystem(auth) {
  if (!['SUPER_ADMIN', 'ADMIN'].includes(auth.roleKey)) {
    throw new AppError('You do not have permission to read system information', 403);
  }

  const [users, sessions, activeSessions, migrations] = await Promise.all([
    prisma.users.count(),
    prisma.user_sessions.count(),
    prisma.user_sessions.count({ where: { revoked_at: null, expires_at: { gt: new Date() } } }),
    prisma.$queryRaw`SELECT 1 AS ok`,
  ]);

  const database = await prisma.$queryRaw`SELECT DATABASE() AS name, VERSION() AS version`;

  return {
    items: [
      { metric: 'API status', value: 'Operational', category: 'service' },
      { metric: 'Database', value: database?.[0]?.name || 'unknown', category: 'service' },
      { metric: 'Database version', value: database?.[0]?.version || 'unknown', category: 'service' },
      { metric: 'Registered users', value: users, category: 'usage' },
      { metric: 'Active sessions', value: activeSessions, category: 'security' },
      { metric: 'Total sessions', value: sessions, category: 'security' },
      { metric: 'Schema check', value: migrations?.[0]?.ok === 1 ? 'Passed' : 'Unknown', category: 'service' },
    ],
    summary: { generatedAt: new Date().toISOString() },
    pagination: buildPagination(7, 1, 7),
  };
}

export async function getDashboardResource(auth, resource, query) {
  const paging = parsePaging(query);

  switch (resource) {
    case 'users':
      return listUsers(auth, query, paging);
    case 'companies':
      return listCompanies(auth, query, paging);
    case 'bookings':
      return listBookings(auth, query, paging);
    case 'schedules':
      return listSchedules(auth, query, paging);
    case 'buses':
      return listBuses(auth, query, paging);
    case 'routes':
      return listRoutes(auth, query, paging);
    case 'payments':
      return listPayments(auth, query, paging);
    case 'refunds':
      return listRefunds(auth, query, paging);
    case 'complaints':
      return listComplaints(auth, query, paging);
    case 'audit-logs':
      return listAuditLogs(auth, query, paging);
    case 'tickets':
    case 'manifests':
      if (resource === 'manifests' && !can(auth, 'manifests.read') && !can(auth, 'tickets.read')) {
        throw new AppError('You do not have permission to read manifests', 403);
      }
      return listTickets(auth, query, paging);
    case 'trips':
    case 'trips-history':
      return listTrips(auth, { ...query, status: resource === 'trips-history' ? 'ARRIVED' : query.status }, paging);
    case 'security-events':
      return listSecurityEvents(auth, query, paging);
    case 'reports':
      return listReports(auth);
    case 'system':
      return listSystem(auth);
    default:
      throw new AppError(`Unknown dashboard resource: ${resource}`, 404);
  }
}

async function findScopedCompanyForBooking(bookingId, auth) {
  const booking = await prisma.bookings.findUnique({
    where: { id: BigInt(bookingId) },
    select: {
      id: true,
      passenger_id: true,
      status: true,
      schedules: { select: { routes: { select: { company_id: true } } } },
    },
  });

  if (!booking) throw new AppError('Booking not found', 404);

  if (auth.roleKey === 'PASSENGER' && number(booking.passenger_id) !== auth.userId) {
    throw new AppError('You do not have access to this booking', 403);
  }

  if (auth.companyId && number(booking.schedules.routes.company_id) !== auth.companyId) {
    throw new AppError('You do not have access to this company booking', 403);
  }

  if (
    !['PASSENGER', 'SUPER_ADMIN', 'ADMIN'].includes(auth.roleKey) &&
    !auth.companyId
  ) {
    throw new AppError('A company context is required', 403);
  }

  return booking;
}

export async function performDashboardAction(auth, action, body, req) {
  switch (action) {
    case 'notifications.read': {
      const result = await prisma.notifications.updateMany({
        where: { user_id: BigInt(auth.userId), is_read: false },
        data: { is_read: true },
      });
      return { updated: result.count };
    }
    case 'notifications.read-one': {
      const id = Number.parseInt(body.id, 10);
      if (!Number.isFinite(id)) throw new AppError('Notification id is required', 400);
      await prisma.notifications.updateMany({
        where: { id: BigInt(id), user_id: BigInt(auth.userId) },
        data: { is_read: true },
      });
      return { updated: 1 };
    }
    case 'profile.update': {
      const data = {};
      if (body.fullName !== undefined) data.full_name = String(body.fullName).trim().slice(0, 160);
      if (body.phone !== undefined) data.phone = String(body.phone).trim().slice(0, 30);
      if (body.email !== undefined) data.email = String(body.email).trim().toLowerCase().slice(0, 190);
      data.updated_at = new Date();

      if (!data.full_name && body.fullName !== undefined) {
        throw new AppError('Full name cannot be empty', 400);
      }

      const updated = await prisma.users.update({
        where: { id: BigInt(auth.userId) },
        data,
        include: {
          roles: { select: { name: true } },
          company_staff: { include: { companies: { select: { id: true, name: true } } } },
          user_roles: true,
        },
      });

      await recordAudit({
        userId: auth.userId,
        action: 'PROFILE_UPDATED',
        entityType: 'user',
        entityId: auth.userId,
        details: { fields: Object.keys(body) },
        req,
      });

      return {
        user: {
          id: number(updated.id),
          fullName: updated.full_name,
          email: updated.email,
          phone: updated.phone,
        },
      };
    }
    case 'companies.verify': {
      if (!can(auth, 'companies.verify')) throw new AppError('You cannot verify companies', 403);
      const companyId = Number.parseInt(body.companyId, 10);
      if (!Number.isFinite(companyId)) throw new AppError('Company id is required', 400);

      const company = await prisma.companies.update({
        where: { id: BigInt(companyId) },
        data: {
          is_verified: Boolean(body.verified),
          verified_by: BigInt(auth.userId),
          verified_at: body.verified ? new Date() : null,
        },
      });

      await recordAudit({
        userId: auth.userId,
        action: body.verified ? 'COMPANY_VERIFIED' : 'COMPANY_UNVERIFIED',
        entityType: 'company',
        entityId: companyId,
        details: { name: company.name },
        req,
      });

      return { companyId, isVerified: company.is_verified };
    }
    case 'users.toggle-active': {
      if (!can(auth, 'users.manage')) throw new AppError('You cannot manage users', 403);
      const userId = Number.parseInt(body.userId, 10);
      if (!Number.isFinite(userId)) throw new AppError('User id is required', 400);
      if (userId === auth.userId) throw new AppError('You cannot change your own account status', 400);

      const target = await prisma.users.findUnique({
        where: { id: BigInt(userId) },
        include: { roles: { select: { name: true } } },
      });
      if (!target) throw new AppError('User not found', 404);

      if (target.roles.name === 'SUPER_ADMIN' && auth.roleKey !== 'SUPER_ADMIN') {
        throw new AppError('Only a super administrator can change this account', 403);
      }

      if (auth.companyId) {
        const membership = await prisma.company_staff.findFirst({
          where: { user_id: BigInt(userId), company_id: BigInt(auth.companyId) },
        });
        if (!membership) {
          throw new AppError('You can only manage staff in your company', 403);
        }
      }

      const isActive =
        body.isActive === undefined ? !target.is_active : Boolean(body.isActive);

      await prisma.users.update({
        where: { id: BigInt(userId) },
        data: { is_active: isActive, updated_at: new Date() },
      });

      if (!isActive) {
        await prisma.user_sessions.updateMany({
          where: { user_id: BigInt(userId), revoked_at: null },
          data: { revoked_at: new Date() },
        });
      }

      await recordAudit({
        userId: auth.userId,
        action: isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
        entityType: 'user',
        entityId: userId,
        details: { target: target.email },
        req,
      });

      return { userId, isActive };
    }
    case 'tickets.verify': {
      if (!can(auth, 'tickets.scan')) {
        throw new AppError('You do not have permission to verify tickets', 403);
      }

      const ticketNumber = String(body.ticketNumber || '').trim();
      if (!ticketNumber) throw new AppError('Ticket number is required', 400);

      const ticket = await prisma.booking_passengers.findUnique({
        where: { ticket_number: ticketNumber },
        include: {
          seats: { select: { seat_number: true } },
          bookings: {
            include: {
              users: { select: { full_name: true } },
              schedules: {
                include: {
                  routes: { select: { origin_city: true, destination_city: true, company_id: true } },
                  buses: { select: { plate_number: true } },
                },
              },
            },
          },
        },
      });

      if (!ticket) throw new AppError('Ticket not found', 404);

      const companyId = number(ticket.bookings.schedules.routes.company_id);
      if (auth.companyId && companyId !== auth.companyId) {
        throw new AppError('This ticket belongs to another company', 403);
      }

      let result = 'ACCEPTED';
      if (ticket.ticket_status === 'USED') result = 'ALREADY_USED';
      else if (ticket.ticket_status === 'CANCELLED') result = 'CANCELLED';
      else if (ticket.ticket_status === 'REFUNDED') result = 'INVALID';
      else if (ticket.bookings.status === 'CANCELLED' || ticket.bookings.status === 'REFUNDED') {
        result = 'UNPAID';
      } else if (ticket.bookings.status !== 'CONFIRMED') {
        result = 'UNPAID';
      }

      if (result === 'ACCEPTED') {
        await prisma.booking_passengers.update({
          where: { id: ticket.id },
          data: {
            ticket_status: 'USED',
            first_scanned_at: ticket.first_scanned_at || new Date(),
            checked_in_at: new Date(),
          },
        });
      }

      await prisma.ticket_scan_history.create({
        data: {
          booking_passenger_id: ticket.id,
          inspector_id: BigInt(auth.userId),
          scan_result: result,
        },
      });

      await recordAudit({
        userId: auth.userId,
        action: 'TICKET_SCANNED',
        entityType: 'ticket',
        entityId: ticket.id,
        details: { ticketNumber, result },
        req,
      });

      return {
        result,
        ticket: {
          ticketNumber: ticket.ticket_number,
          passengerName: ticket.passenger_name,
          seat: ticket.seats.seat_number,
          bookingRef: ticket.bookings.booking_ref,
          passenger: ticket.bookings.users.full_name,
          route: `${ticket.bookings.schedules.routes.origin_city} → ${ticket.bookings.schedules.routes.destination_city}`,
          bus: ticket.bookings.schedules.buses.plate_number,
          departureTime: ticket.bookings.schedules.departure_time,
          status: result === 'ACCEPTED' ? 'USED' : ticket.ticket_status,
        },
      };
    }
    case 'trips.update': {
      if (!can(auth, 'trips.update') && !can(auth, 'schedules.manage')) {
        throw new AppError('You do not have permission to update trip status', 403);
      }

      const scheduleId = Number.parseInt(body.scheduleId, 10);
      const status = safeStatus(body.status, SCHEDULE_STATUS);
      if (!Number.isFinite(scheduleId) || !status) {
        throw new AppError('A valid schedule id and status are required', 400);
      }

      const schedule = await prisma.schedules.findUnique({
        where: { id: BigInt(scheduleId) },
        include: { routes: { select: { company_id: true } } },
      });
      if (!schedule) throw new AppError('Trip not found', 404);

      if (auth.roleKey === 'DRIVER' && number(schedule.driver_id) !== auth.userId) {
        throw new AppError('You can only update your assigned trips', 403);
      }
      if (auth.companyId && number(schedule.routes.company_id) !== auth.companyId) {
        throw new AppError('This trip belongs to another company', 403);
      }

      await prisma.schedules.update({
        where: { id: schedule.id },
        data: { status },
      });

      await prisma.trip_events.create({
        data: {
          schedule_id: schedule.id,
          event_type:
            status === 'DEPARTED'
              ? 'TRIP_STARTED'
              : status === 'ARRIVED'
                ? 'TRIP_COMPLETED'
                : status === 'CANCELLED'
                  ? 'TRIP_CANCELLED'
                  : status === 'BOARDING'
                    ? 'BOARDING_STARTED'
                    : 'STOP_REACHED',
          description: `Trip status updated to ${status}`,
          created_by: BigInt(auth.userId),
        },
      });

      await recordAudit({
        userId: auth.userId,
        action: 'TRIP_STATUS_UPDATED',
        entityType: 'schedule',
        entityId: scheduleId,
        details: { status },
        req,
      });

      return { scheduleId, status };
    }
    case 'refunds.update': {
      if (!can(auth, 'refunds.manage')) {
        throw new AppError('You do not have permission to process refunds', 403);
      }

      const refundId = Number.parseInt(body.refundId, 10);
      const status = safeStatus(body.status, REFUND_STATUS);
      if (!Number.isFinite(refundId) || !status) {
        throw new AppError('A valid refund id and status are required', 400);
      }

      const refund = await prisma.refunds.findUnique({
        where: { id: BigInt(refundId) },
        include: {
          payments: {
            include: {
              bookings: {
                include: {
                  schedules: { include: { routes: { select: { company_id: true } } } },
                },
              },
            },
          },
        },
      });
      if (!refund) throw new AppError('Refund not found', 404);

      if (auth.companyId) {
        const companyId = number(refund.payments.bookings.schedules.routes.company_id);
        if (companyId !== auth.companyId) {
          throw new AppError('This refund belongs to another company', 403);
        }
      }

      const updated = await prisma.refunds.update({
        where: { id: refund.id },
        data: {
          status,
          processed_by: BigInt(auth.userId),
          processed_at: ['APPROVED', 'REJECTED', 'PROCESSED'].includes(status)
            ? new Date()
            : null,
        },
      });

      await prisma.notifications.create({
        data: {
          user_id: refund.payments.bookings.passenger_id,
          channel: 'IN_APP',
          title: 'Refund update',
          message: `Your refund request ${refund.payments.transaction_ref} is now ${status.toLowerCase()}.`,
        },
      });

      await recordAudit({
        userId: auth.userId,
        action: 'REFUND_STATUS_UPDATED',
        entityType: 'refund',
        entityId: refundId,
        details: { status },
        req,
      });

      return { refundId, status: updated.status };
    }
    case 'complaints.update': {
      if (!can(auth, 'complaints.manage')) {
        throw new AppError('You do not have permission to manage support requests', 403);
      }

      const complaintId = Number.parseInt(body.complaintId, 10);
      if (!Number.isFinite(complaintId)) throw new AppError('Complaint id is required', 400);

      const complaint = await prisma.complaints.findUnique({
        where: { id: BigInt(complaintId) },
        include: {
          bookings: {
            include: { schedules: { include: { routes: { select: { company_id: true } } } } },
          },
        },
      });
      if (!complaint) throw new AppError('Support request not found', 404);

      if (auth.companyId && complaint.bookings) {
        const companyId = number(complaint.bookings.schedules.routes.company_id);
        if (companyId !== auth.companyId) {
          throw new AppError('This request belongs to another company', 403);
        }
      }

      const status = body.status ? safeStatus(body.status, COMPLAINT_STATUS) : undefined;
      if (body.status && !status) throw new AppError('Invalid support status', 400);

      const data = {};
      if (status) {
        data.status = status;
        data.resolved_at = ['RESOLVED', 'CLOSED'].includes(status) ? new Date() : null;
      }
      if (body.assignToMe) data.assigned_to = BigInt(auth.userId);
      if (body.assignedTo === null) data.assigned_to = null;

      const updated = await prisma.complaints.update({
        where: { id: complaint.id },
        data,
      });

      if (body.message) {
        await prisma.support_messages.create({
          data: {
            complaint_id: complaint.id,
            sender_user_id: BigInt(auth.userId),
            message: String(body.message).slice(0, 5000),
          },
        });
      }

      await recordAudit({
        userId: auth.userId,
        action: 'SUPPORT_REQUEST_UPDATED',
        entityType: 'complaint',
        entityId: complaintId,
        details: { status: updated.status, message: Boolean(body.message) },
        req,
      });

      return { complaintId, status: updated.status };
    }
    case 'complaints.create': {
      if (!can(auth, 'complaints.create')) {
        throw new AppError('You do not have permission to create support requests', 403);
      }
      const subject = String(body.subject || '').trim();
      const description = String(body.description || '').trim();
      if (!subject || !description) {
        throw new AppError('Subject and description are required', 400);
      }

      const complaint = await prisma.complaints.create({
        data: {
          passenger_id: BigInt(auth.userId),
          subject: subject.slice(0, 180),
          description: description.slice(0, 5000),
        },
      });

      await recordAudit({
        userId: auth.userId,
        action: 'SUPPORT_REQUEST_CREATED',
        entityType: 'complaint',
        entityId: complaint.id,
        details: { subject },
        req,
      });

      return { complaintId: number(complaint.id), status: complaint.status };
    }
    case 'bookings.cancel': {
      const bookingId = Number.parseInt(body.bookingId, 10);
      if (!Number.isFinite(bookingId)) throw new AppError('Booking id is required', 400);

      const booking = await findScopedCompanyForBooking(bookingId, auth);
      if (['CANCELLED', 'COMPLETED', 'REFUNDED'].includes(booking.status)) {
        throw new AppError('This booking cannot be cancelled', 400);
      }

      await prisma.bookings.update({
        where: { id: BigInt(bookingId) },
        data: { status: 'CANCELLED', updated_at: new Date() },
      });
      await prisma.booking_passengers.updateMany({
        where: { booking_id: BigInt(bookingId) },
        data: { ticket_status: 'CANCELLED' },
      });
      await recordAudit({
        userId: auth.userId,
        action: 'BOOKING_CANCELLED',
        entityType: 'booking',
        entityId: bookingId,
        details: null,
        req,
      });

      return { bookingId, status: 'CANCELLED' };
    }
    default:
      throw new AppError(`Unknown dashboard action: ${action}`, 404);
  }
}

export async function getSystemHealth(auth) {
  if (!['SUPER_ADMIN', 'ADMIN'].includes(auth.roleKey)) {
    throw new AppError('You do not have permission to read system health', 403);
  }

  const startedAt = Date.now();
  await prisma.$queryRaw`SELECT 1`;
  return {
    status: 'up',
    database: 'up',
    latencyMs: Date.now() - startedAt,
    timestamp: new Date().toISOString(),
  };
}

export async function createDemoPasswordHash(password) {
  return hashPassword(password);
}

export default {
  getDashboardSummary,
  getDashboardResource,
  performDashboardAction,
  getSystemHealth,
};
