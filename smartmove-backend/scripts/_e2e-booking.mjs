import { prisma } from '../src/config/database.js';
import { env } from '../src/config/env.js';
import { signAccessToken, hashToken, getTokenExpiry } from '../src/utils/generateToken.js';

const BASE = `http://localhost:${env.PORT || 5000}/api`;
const SECRET = env.PAYMENT_WEBHOOK_SECRET;
const results = [];
const sessions = [];

function record(name, ok, detail = '') {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}${detail ? ` :: ${detail}` : ''}`);
}

function pad(v) {
  return String(v).padStart(2, '0');
}

async function mint(email, companyId = null) {
  const user = await prisma.users.findUnique({
    where: { email },
    include: { roles: true, company_staff: { select: { company_id: true } } },
  });
  if (!user) throw new Error(`Missing test account: ${email}`);
  const membership = companyId
    ? user.company_staff.find((s) => Number(s.company_id) === Number(companyId))
    : user.company_staff[0] || null;
  const cid = companyId ?? (membership ? Number(membership.company_id) : null);
  const token = signAccessToken({ userId: user.id, role: user.roles?.name, companyId: cid });
  const session = await prisma.user_sessions.create({
    data: { user_id: user.id, token_hash: hashToken(token), expires_at: getTokenExpiry(token) },
  });
  const ctx = { email, userId: Number(user.id), companyId: cid, token, sessionId: Number(session.id) };
  sessions.push(ctx);
  return ctx;
}

async function api(method, path, { auth, body, headers = {} } = {}) {
  const h = { 'Content-Type': 'application/json', ...headers };
  if (auth?.token) h.Authorization = `Bearer ${auth.token}`;
  if (auth?.companyId) h['X-Company-Id'] = String(auth.companyId);
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: h,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    return { status: 0, body: { message: `network error: ${error.message}` } };
  }
  const text = await res.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  return { status: res.status, body: parsed };
}

function dataOf(response) {
  return response?.body?.data;
}

function saveEventId(provider, providerEventId) {
  return { id: providerEventId, provider };
}

async function main() {
  const passenger = await mint('passenger@example.test');
  const manager = await mint('manager@smartmove.test', 1);
  const inspector = await mint('inspector@example.test', 1);
  const conductor = await mint('conductor@smartmove.test', 1);
  const driver = await mint('driver@example.test', 1);
  const owner5 = await mint('kamana@gmail.com', 5);
  const superadmin = await mint('superadmin@smartmove.test');

  const createdBookingIds = [];
  let createdScheduleId = null;
  let createdScheduleDate = null;

  try {
    // ---------- 1. Public discovery across companies ----------
    const publicTrips = await api('GET', '/availability/public/trips?days=120');
    record('public trip discovery returns 200 without auth', publicTrips.status === 200, `status=${publicTrips.status}`);
    const trips = dataOf(publicTrips)?.trips || [];
    const companyIds = [...new Set(trips.map((t) => Number(t.companyId)).filter(Boolean))];
    record('public discovery returns operator metadata', trips.length > 0 && trips.every((t) => Number.isFinite(Number(t.companyId))), `trips=${trips.length} companies=${companyIds.join(',')}`);
    const company5Trip = trips.find((t) => Number(t.companyId) === 5);
    record('company 5 published trip is discoverable', Boolean(company5Trip), company5Trip ? `schedule=${company5Trip.id} origin=${company5Trip.origin}` : 'not found');

    // ---------- 2. Manager publishes a fresh company-1 trip ----------
    let createScheduleRes = null;
    let departure = null;
    let arrival = null;
    for (let attempt = 0; attempt < 8 && !createdScheduleId; attempt += 1) {
      const baseDay = new Date();
      baseDay.setDate(baseDay.getDate() + 20 + attempt);
      baseDay.setHours(12, 0, 0, 0);
      createdScheduleDate = `${baseDay.getFullYear()}-${pad(baseDay.getMonth() + 1)}-${pad(baseDay.getDate())}`;
      departure = new Date(baseDay);
      departure.setHours(8, 0, 0, 0);
      arrival = new Date(baseDay);
      arrival.setHours(11, 0, 0, 0);

      createScheduleRes = await api('POST', '/schedules', {
        auth: manager,
        body: {
          routeId: 1,
          busId: 4,
          driverId: 2,
          departureTime: departure.toISOString(),
          arrivalTime: arrival.toISOString(),
          basePrice: 5000,
          vipPrice: 8000,
        },
      });
      createdScheduleId = Number(dataOf(createScheduleRes)?.id) || null;
    }
    record('manager can publish a schedule', createScheduleRes?.status === 201 && Boolean(createdScheduleId), `status=${createScheduleRes?.status} ${createScheduleRes?.body?.message || ''}`);
    if (!createdScheduleId) throw new Error('Could not create the booking test schedule');

    const searchRes = await api('GET', `/availability/public/trips?from=Kigali&to=Huye&date=${createdScheduleDate}&passengers=2`);
    const searchTrips = dataOf(searchRes)?.trips || [];
    const discovered = searchTrips.find((t) => Number(t.id) === createdScheduleId);
    record('newly published trip appears in public search', searchRes.status === 200 && Boolean(discovered), `status=${searchRes.status} schedule=${createdScheduleId} found=${Boolean(discovered)} seats=${discovered?.seatsAvailable}`);
    record('public search route/date/availability correct', Boolean(discovered) && discovered.origin === 'Kigali' && discovered.destination === 'Huye' && discovered.seatsAvailable >= 5, discovered ? `${discovered.origin}->${discovered.destination} seats=${discovered.seatsAvailable}` : 'missing');

    const multiOperator = await api('GET', '/availability/public/trips?days=120');
    const multiCompanyIds = [...new Set((dataOf(multiOperator)?.trips || []).map((t) => Number(t.companyId)).filter(Boolean))];
    record('public discovery spans multiple operators after publish', multiOperator.status === 200 && multiCompanyIds.includes(1) && multiCompanyIds.includes(5), `companies=${multiCompanyIds.join(',')}`);

    const crossCompanySchedule = await api('POST', '/schedules', {
      auth: owner5,
      body: {
        routeId: 1,
        busId: 4,
        driverId: 2,
        departureTime: departure.toISOString(),
        arrivalTime: arrival.toISOString(),
        basePrice: 5000,
        vipPrice: 8000,
      },
    });
    record('owner cannot schedule on another company route', crossCompanySchedule.status === 403, `status=${crossCompanySchedule.status} ${crossCompanySchedule.body?.message || ''}`);

    // ---------- 3. Seat map and holds ----------
    const seatsRes = await api('GET', `/bookings/schedules/${createdScheduleId}/seats`, { auth: passenger });
    const seatRows = dataOf(seatsRes)?.seats || [];
    const available = seatRows.filter((s) => s.status === 'AVAILABLE');
    const regularSeats = available.filter((s) => s.seatType !== 'VIP');
    const vipSeats = available.filter((s) => s.seatType === 'VIP');
    record('seat map returns bookable seats', seatsRes.status === 200 && regularSeats.length >= 4 && vipSeats.length >= 1, `status=${seatsRes.status} available=${available.length} regular=${regularSeats.length} vip=${vipSeats.length}`);

    if (regularSeats.length < 4 || vipSeats.length < 1) {
      throw new Error('Not enough seat inventory to run the booking tests');
    }

    const seatA = regularSeats[0];
    const seatB = vipSeats[0];
    const seatC = regularSeats[1];
    const seatD = regularSeats[2];
    const seatE = regularSeats[3];

    const holdA = await api('POST', '/bookings/seat-holds', { auth: passenger, body: { scheduleId: createdScheduleId, seatId: seatA.id } });
    record('passenger can hold a seat', holdA.status === 201 && Boolean(dataOf(holdA)?.holdToken), `status=${holdA.status}`);
    const holdTokenA1 = dataOf(holdA)?.holdToken;

    const conflictHold = await api('POST', '/bookings/seat-holds', { auth: superadmin, body: { scheduleId: createdScheduleId, seatId: seatA.id } });
    record('another user cannot hold a reserved seat', conflictHold.status === 409, `status=${conflictHold.status} ${conflictHold.body?.message || ''}`);

    const releaseA = await api('POST', '/bookings/seat-holds/release', { auth: passenger, body: { holdToken: holdTokenA1 } });
    record('passenger can release own hold', releaseA.status === 200 && dataOf(releaseA)?.released === true, `status=${releaseA.status}`);

    const reHoldA = await api('POST', '/bookings/seat-holds', { auth: passenger, body: { scheduleId: createdScheduleId, seatId: seatA.id } });
    const holdB = await api('POST', '/bookings/seat-holds', { auth: passenger, body: { scheduleId: createdScheduleId, seatId: seatB.id } });
    record('passenger can re-hold and hold a second seat', reHoldA.status === 201 && holdB.status === 201, `a=${reHoldA.status} b=${holdB.status}`);

    const badSeatHold = await api('POST', '/bookings/seat-holds', { auth: passenger, body: { scheduleId: createdScheduleId, seatId: 999999 } });
    record('invalid seat id is rejected', badSeatHold.status === 400, `status=${badSeatHold.status} ${badSeatHold.body?.message || ''}`);

    // ---------- 4. Booking creation (PENDING, backend price) ----------
    const expectedTotal = 5000 + 8000;
    const createBookingRes = await api('POST', '/bookings', {
      auth: passenger,
      body: {
        scheduleId: createdScheduleId,
        contactPhone: '0788000000',
        passengers: [
          { passengerName: 'Alice Passenger', passengerPhone: '0788111111', seatId: seatA.id },
          { passengerName: 'Bob Passenger', passengerPhone: '0788222222', seatId: seatB.id },
        ],
      },
    });
    const booking1 = dataOf(createBookingRes);
    if (Number.isFinite(booking1?.booking?.id)) createdBookingIds.push(Number(booking1.booking.id));
    record('passenger can create a booking', createBookingRes.status === 201 && booking1?.booking?.status === 'PENDING', `status=${createBookingRes.status} booking=${booking1?.booking?.id} ${booking1?.booking?.status}`);
    record('backend calculates authoritative fare', Number(booking1?.booking?.totalAmount) === expectedTotal, `expected=${expectedTotal} actual=${booking1?.booking?.totalAmount}`);
    record('booking issues one VALID ticket per passenger', (booking1?.tickets || []).length === 2 && booking1.tickets.every((t) => t.status === 'VALID' && t.qrToken && t.qrToken.length >= 32), `tickets=${(booking1?.tickets || []).length}`);
    const ticketA = booking1?.tickets?.[0];
    const ticketB = booking1?.tickets?.[1];

    const duplicateSeat = await api('POST', '/bookings', {
      auth: passenger,
      body: { scheduleId: createdScheduleId, passengers: [{ passengerName: 'Copy Cat', seatId: seatA.id }] },
    });
    record('double booking of same seat is blocked', duplicateSeat.status === 409, `status=${duplicateSeat.status} ${duplicateSeat.body?.message || ''}`);

    const myBookings = await api('GET', '/bookings/my', { auth: passenger });
    const myList = dataOf(myBookings) || [];
    const myBooking1 = myList.find((b) => Number(b.id) === Number(booking1?.booking?.id));
    record('passenger booking appears in My Bookings', myBookings.status === 200 && myBooking1?.status === 'PENDING' && myBooking1?.paymentStatus === 'PENDING', `status=${myBookings.status} found=${Boolean(myBooking1)}`);

    const managerMyBookings = await api('GET', '/bookings/my', { auth: manager });
    const managerList = dataOf(managerMyBookings) || [];
    record('company manager /bookings/my does not leak passenger bookings', managerMyBookings.status === 200 && !managerList.some((b) => Number(b.id) === Number(booking1?.booking?.id)), `status=${managerMyBookings.status} count=${managerList.length}`);

    const ownerBookingGet = await api('GET', `/bookings/${booking1.booking.id}`, { auth: owner5 });
    record('cross-company booking detail is denied', ownerBookingGet.status === 403, `status=${ownerBookingGet.status} ${ownerBookingGet.body?.message || ''}`);
    const managerBookingGet = await api('GET', `/bookings/${booking1.booking.id}`, { auth: manager });
    record('same-company staff can read booking detail', managerBookingGet.status === 200, `status=${managerBookingGet.status}`);

    // ---------- 5. Unpaid ticket cannot board ----------
    const unpaidScan = await api('POST', '/tickets/scan', { auth: inspector, body: { qrValue: ticketA.qrToken, scheduleId: createdScheduleId } });
    record('unpaid ticket is rejected at boarding', unpaidScan.status === 200 && dataOf(unpaidScan)?.result === 'UNPAID' && dataOf(unpaidScan)?.ok === false, `result=${dataOf(unpaidScan)?.result}`);

    // ---------- 6. Payment lifecycle ----------
    const initPay1 = await api('POST', '/payments/initiate', { auth: passenger, body: { bookingId: booking1.booking.id, method: 'MTN_MOMO', phone: '0788000000' } });
    const payment1 = dataOf(initPay1)?.payment;
    record('passenger can initiate a mobile money payment', initPay1.status === 201 && payment1?.status === 'PENDING' && Boolean(payment1?.transactionRef), `status=${initPay1.status} ref=${payment1?.transactionRef}`);
    const ref1 = payment1?.transactionRef;

    if (SECRET) {
      const noSecret = await api('POST', '/payments/webhook/confirm', {
        body: { provider: 'MTN', providerEventId: `evt-nosecret-${Date.now()}`, transactionRef: ref1, status: 'SUCCESS', amount: expectedTotal },
      });
      record('webhook without configured secret header is rejected', noSecret.status === 401, `status=${noSecret.status}`);

      const wrongSecret = await api('POST', '/payments/webhook/confirm', {
        headers: { 'x-smartmove-webhook-secret': 'definitely-wrong' },
        body: { provider: 'MTN', providerEventId: `evt-wrongsecret-${Date.now()}`, transactionRef: ref1, status: 'SUCCESS', amount: expectedTotal },
      });
      record('webhook with wrong secret is rejected', wrongSecret.status === 401, `status=${wrongSecret.status}`);
    } else {
      record('webhook shared secret is configured', false, 'PAYMENT_WEBHOOK_SECRET is not set');
    }

    const webhookHeaders = SECRET ? { 'x-smartmove-webhook-secret': SECRET } : {};

    const unknownRef = await api('POST', '/payments/webhook/confirm', {
      headers: webhookHeaders,
      body: { provider: 'MTN', providerEventId: `evt-unknown-${Date.now()}`, transactionRef: 'PAY-DOES-NOT-EXIST', status: 'SUCCESS' },
    });
    record('webhook for unknown transaction is rejected', unknownRef.status === 404, `status=${unknownRef.status} ${unknownRef.body?.message || ''}`);

    const mismatch = await api('POST', '/payments/webhook/confirm', {
      headers: webhookHeaders,
      body: { provider: 'MTN', providerEventId: `evt-mismatch-${Date.now()}`, transactionRef: ref1, status: 'SUCCESS', amount: expectedTotal + 1000 },
    });
    record('webhook amount mismatch is rejected', mismatch.status === 409, `status=${mismatch.status} ${mismatch.body?.message || ''}`);

    const pendingEvent = await api('POST', '/payments/webhook/confirm', {
      headers: webhookHeaders,
      body: { provider: 'MTN', providerEventId: `evt-pending-${Date.now()}`, transactionRef: ref1, status: 'PENDING', amount: expectedTotal },
    });
    record('provider PENDING status is recorded without confirming booking', pendingEvent.status === 200 && dataOf(pendingEvent)?.status === 'PENDING', `status=${pendingEvent.status} result=${dataOf(pendingEvent)?.status}`);

    const failedEvent = await api('POST', '/payments/webhook/confirm', {
      headers: webhookHeaders,
      body: { provider: 'MTN', providerEventId: `evt-failed-${Date.now()}`, transactionRef: ref1, status: 'FAILED', amount: expectedTotal },
    });
    record('provider FAILED status marks payment failed', failedEvent.status === 200 && dataOf(failedEvent)?.status === 'FAILED', `status=${failedEvent.status} result=${dataOf(failedEvent)?.status}`);

    const failedState = await api('GET', `/bookings/${booking1.booking.id}`, { auth: passenger });
    const failedPayments = dataOf(failedState)?.payments || [];
    record('failed payment leaves booking PENDING', dataOf(failedState)?.status === 'PENDING' && failedPayments[0]?.status === 'FAILED', `booking=${dataOf(failedState)?.status} payment=${failedPayments[0]?.status}`);

    const initPay2 = await api('POST', '/payments/initiate', { auth: passenger, body: { bookingId: booking1.booking.id, method: 'MTN_MOMO', phone: '0788000000' } });
    const payment2 = dataOf(initPay2)?.payment;
    record('retry creates a fresh PENDING payment', initPay2.status === 201 && payment2?.status === 'PENDING' && payment2?.transactionRef !== ref1, `ref=${payment2?.transactionRef}`);
    const ref2 = payment2?.transactionRef;

    const successEventId = `evt-success-${Date.now()}`;
    const successEvent = await api('POST', '/payments/webhook/confirm', {
      headers: webhookHeaders,
      body: { provider: 'MTN', providerEventId: successEventId, transactionRef: ref2, status: 'SUCCESS', amount: expectedTotal, paidAt: new Date().toISOString() },
    });
    record('verified SUCCESS webhook confirms the booking', successEvent.status === 200 && dataOf(successEvent)?.status === 'SUCCESS', `status=${successEvent.status} result=${dataOf(successEvent)?.status}`);

    const confirmedBooking = await api('GET', `/bookings/${booking1.booking.id}`, { auth: passenger });
    record('booking becomes CONFIRMED after payment', dataOf(confirmedBooking)?.status === 'CONFIRMED', `booking=${dataOf(confirmedBooking)?.status}`);

    const duplicateEvent = await api('POST', '/payments/webhook/confirm', {
      headers: webhookHeaders,
      body: { provider: 'MTN', providerEventId: successEventId, transactionRef: ref2, status: 'SUCCESS', amount: expectedTotal },
    });
    record('duplicate webhook event is idempotent', duplicateEvent.status === 200 && dataOf(duplicateEvent)?.duplicate === true, `duplicate=${dataOf(duplicateEvent)?.duplicate}`);

    const lateFailure = await api('POST', '/payments/webhook/confirm', {
      headers: webhookHeaders,
      body: { provider: 'MTN', providerEventId: `evt-late-fail-${Date.now()}`, transactionRef: ref2, status: 'FAILED', amount: expectedTotal },
    });
    const latePayment = await prisma.payments.findUnique({ where: { transaction_ref: ref2 }, select: { status: true } });
    record('a late failure cannot downgrade a successful payment', lateFailure.status === 200 && dataOf(lateFailure)?.status === 'SUCCESS' && latePayment?.status === 'SUCCESS', `result=${dataOf(lateFailure)?.status} db=${latePayment?.status}`);

    // ---------- 7. Tickets reflect confirmed payment ----------
    const myTickets = await api('GET', '/tickets/my', { auth: passenger });
    const tickets = dataOf(myTickets) || [];
    const ticketAView = tickets.find((t) => Number(t.id) === Number(ticketA.id));
    record('My Tickets shows confirmed, paid ticket', myTickets.status === 200 && ticketAView?.status === 'CONFIRMED' && ticketAView?.paymentStatus === 'SUCCESS', `status=${ticketAView?.status} payment=${ticketAView?.paymentStatus}`);
    record('ticket exposes QR value and schedule', Boolean(ticketAView?.qrValue) && Number(ticketAView?.scheduleId) === createdScheduleId, `qrLen=${ticketAView?.qrValue?.length} schedule=${ticketAView?.scheduleId}`);

    const ticketGetOwner = await api('GET', `/tickets/${ticketA.id}`, { auth: passenger });
    const ticketGetCompany = await api('GET', `/tickets/${ticketA.id}`, { auth: inspector });
    const ticketGetOtherCompany = await api('GET', `/tickets/${ticketA.id}`, { auth: owner5 });
    record('ticket detail readable by owner', ticketGetOwner.status === 200, `status=${ticketGetOwner.status}`);
    record('ticket detail readable by same-company staff', ticketGetCompany.status === 200, `status=${ticketGetCompany.status}`);
    record('ticket detail blocked for other company', ticketGetOtherCompany.status === 403, `status=${ticketGetOtherCompany.status}`);

    // ---------- 8. QR boarding validation ----------
    const validScan = await api('POST', '/tickets/scan', { auth: inspector, body: { qrValue: ticketA.qrToken, scheduleId: createdScheduleId } });
    record('confirmed ticket scans as ACCEPTED', validScan.status === 200 && dataOf(validScan)?.result === 'ACCEPTED' && dataOf(validScan)?.ok === true, `result=${dataOf(validScan)?.result}`);

    const duplicateScan = await api('POST', '/tickets/scan', { auth: inspector, body: { qrValue: ticketA.qrToken, scheduleId: createdScheduleId } });
    record('reused QR is rejected as ALREADY_USED', duplicateScan.status === 200 && dataOf(duplicateScan)?.result === 'ALREADY_USED' && dataOf(duplicateScan)?.ok === false, `result=${dataOf(duplicateScan)?.result}`);

    const invalidScan = await api('POST', '/tickets/scan', { auth: inspector, body: { qrValue: 'not-a-real-ticket-xyz-123', scheduleId: createdScheduleId } });
    record('garbage QR is rejected as INVALID', invalidScan.status === 200 && dataOf(invalidScan)?.result === 'INVALID', `result=${dataOf(invalidScan)?.result}`);

    const wrongTripScan = await api('POST', '/tickets/scan', { auth: inspector, body: { qrValue: ticketB.qrToken, scheduleId: 1 } });
    record('ticket scanned against wrong trip is rejected', wrongTripScan.status === 200 && dataOf(wrongTripScan)?.result === 'WRONG_TRIP', `result=${dataOf(wrongTripScan)?.result}`);

    const correctTripScan = await api('POST', '/tickets/scan', { auth: inspector, body: { qrValue: ticketB.qrToken, scheduleId: createdScheduleId } });
    record('wrong-trip attempt did not consume the ticket', correctTripScan.status === 200 && dataOf(correctTripScan)?.result === 'ACCEPTED', `result=${dataOf(correctTripScan)?.result}`);

    const passengerScan = await api('POST', '/tickets/scan', { auth: passenger, body: { qrValue: 'x' } });
    record('passenger cannot use the scan endpoint', passengerScan.status === 403, `status=${passengerScan.status}`);
    const driverScan = await api('POST', '/tickets/scan', { auth: driver, body: { qrValue: 'x' } });
    record('driver cannot use the scan endpoint', driverScan.status === 403, `status=${driverScan.status}`);

    // ---------- 9. Cash confirmation flow (real staff action) ----------
    const booking2Res = await api('POST', '/bookings', {
      auth: passenger,
      body: { scheduleId: createdScheduleId, passengers: [{ passengerName: 'Cash Passenger', seatId: seatC.id }] },
    });
    const booking2 = dataOf(booking2Res);
    if (Number.isFinite(booking2?.booking?.id)) createdBookingIds.push(Number(booking2.booking.id));
    record('second booking created for cash flow', booking2Res.status === 201, `status=${booking2Res.status} seat=${seatC.seatNumber || seatC.id} body=${JSON.stringify(booking2Res.body)}`);
    if (!booking2?.booking?.id) {
      throw new Error(`Cash-flow booking failed: ${JSON.stringify(booking2Res.body)}`);
    }

    const initCash = await api('POST', '/payments/initiate', { auth: passenger, body: { bookingId: booking2.booking.id, method: 'CASH' } });
    const cashPayment = dataOf(initCash)?.payment;
    record('cash payment can be initiated and stays pending', initCash.status === 201 && cashPayment?.method === 'CASH' && cashPayment?.status === 'PENDING', `status=${initCash.status} method=${cashPayment?.method}`);

    const wrongCompanyCash = await api('POST', '/payments/cash/confirm', { auth: owner5, body: { paymentId: cashPayment.id, note: 'wrong company' } });
    record('other company cannot confirm cash payment', wrongCompanyCash.status === 403, `status=${wrongCompanyCash.status}`);

    const cashConfirm = await api('POST', '/payments/cash/confirm', { auth: manager, body: { paymentId: cashPayment.id, note: 'Received at counter' } });
    record('company staff can confirm cash receipt', cashConfirm.status === 200, `status=${cashConfirm.status}`);
    const cashBooking = await api('GET', `/bookings/${booking2.booking.id}`, { auth: passenger });
    record('cash-confirmed booking becomes CONFIRMED', dataOf(cashBooking)?.status === 'CONFIRMED', `booking=${dataOf(cashBooking)?.status}`);

    const ticketCId = (dataOf(booking2Res)?.tickets || [])[0]?.id;

    const unauthorizedScan = await api('POST', '/tickets/scan', { auth: owner5, body: { qrValue: (dataOf(booking2Res)?.tickets || [])[0]?.qrToken, scheduleId: createdScheduleId } });
    const unauthorizedBlocked = unauthorizedScan.status === 403 || (unauthorizedScan.status === 200 && dataOf(unauthorizedScan)?.result === 'UNAUTHORIZED' && dataOf(unauthorizedScan)?.ok === false);
    record('staff from another company cannot validate the ticket', unauthorizedBlocked, `status=${unauthorizedScan.status} result=${dataOf(unauthorizedScan)?.result} message=${unauthorizedScan.body?.message}`);

    const conductorScan = await api('POST', '/tickets/scan', { auth: conductor, body: { qrValue: (dataOf(booking2Res)?.tickets || [])[0]?.qrToken, scheduleId: createdScheduleId } });
    record('conductor can validate the ticket', conductorScan.status === 200 && dataOf(conductorScan)?.result === 'ACCEPTED', `result=${dataOf(conductorScan)?.result}`);
    const conductorScanRow = await prisma.ticket_scan_history.findFirst({ where: { booking_passenger_id: BigInt(ticketCId) }, orderBy: { id: 'desc' } });
    record('scan history records the conductor identity', Number(conductorScanRow?.inspector_id) === Number(conductor.userId) && conductorScanRow?.scan_result === 'ACCEPTED', `inspector=${conductorScanRow?.inspector_id} result=${conductorScanRow?.scan_result}`);

    // ---------- 10. Cancelled ticket ----------
    const booking4Res = await api('POST', '/bookings', {
      auth: passenger,
      body: { scheduleId: createdScheduleId, passengers: [{ passengerName: 'Cancelled Passenger', seatId: seatE.id }] },
    });
    const booking4 = dataOf(booking4Res);
    if (Number.isFinite(booking4?.booking?.id)) createdBookingIds.push(Number(booking4.booking.id));
    const initPay4 = await api('POST', '/payments/initiate', { auth: passenger, body: { bookingId: booking4.booking.id, method: 'MTN_MOMO' } });
    const ref4 = dataOf(initPay4)?.payment?.transactionRef;
    await api('POST', '/payments/webhook/confirm', {
      headers: webhookHeaders,
      body: { provider: 'MTN', providerEventId: `evt-success4-${Date.now()}`, transactionRef: ref4, status: 'SUCCESS', amount: 5000 },
    });
    const cancelRes = await api('POST', `/bookings/${booking4.booking.id}/cancel`, { auth: passenger, body: { reason: 'Changed plans' } });
    record('passenger can cancel a confirmed booking', cancelRes.status === 200 && dataOf(cancelRes)?.status === 'CANCELLED', `status=${cancelRes.status}`);
    const cancelledScan = await api('POST', '/tickets/scan', { auth: inspector, body: { qrValue: (dataOf(booking4Res)?.tickets || [])[0]?.qrToken, scheduleId: createdScheduleId } });
    record('cancelled ticket is rejected at boarding', cancelledScan.status === 200 && dataOf(cancelledScan)?.result === 'CANCELLED' && dataOf(cancelledScan)?.ok === false, `result=${dataOf(cancelledScan)?.result}`);

    // ---------- 11. Manifest and role scoping ----------
    const manifest = await api('GET', `/tickets/manifest/${createdScheduleId}`, { auth: inspector });
    record('ticket agent can read trip manifest', manifest.status === 200, `status=${manifest.status}`);
    record('manifest reflects boarded and cancelled passengers', (dataOf(manifest)?.stats?.totalBoarded || 0) >= 2 && (dataOf(manifest)?.stats?.cancelledBookings || 0) >= 1, `stats=${JSON.stringify(dataOf(manifest)?.stats || {})}`);

    const driverManifest = await api('GET', `/tickets/manifest/${createdScheduleId}`, { auth: driver });
    record('driver can read own-company manifest', driverManifest.status === 200, `status=${driverManifest.status}`);
    const passengerManifest = await api('GET', `/tickets/manifest/${createdScheduleId}`, { auth: passenger });
    record('passenger cannot read manifest', passengerManifest.status === 403, `status=${passengerManifest.status}`);
    const otherCompanyManifest = await api('GET', `/tickets/manifest/${createdScheduleId}`, { auth: owner5 });
    record('other company cannot read manifest', otherCompanyManifest.status === 403, `status=${otherCompanyManifest.status}`);

    const authedTrips = await api('GET', '/availability/trips', { auth: manager });
    record('authenticated availability scoped to company', authedTrips.status === 200 && (dataOf(authedTrips)?.trips || []).every((t) => Number(t.companyId) === 1), `status=${authedTrips.status} companies=${[...new Set((dataOf(authedTrips)?.trips || []).map((t) => t.companyId))].join(',')}`);
  } finally {
    // ---------- Cleanup: cancel created bookings, cancel test schedule, revoke sessions ----------
    for (const id of createdBookingIds) {
      const row = await prisma.bookings.findUnique({ where: { id: BigInt(id) }, select: { status: true } });
      if (row && !['CANCELLED', 'REFUNDED', 'COMPLETED'].includes(row.status)) {
        await api('POST', `/bookings/${id}/cancel`, { auth: passenger, body: { reason: 'Integration test cleanup' } });
      }
    }
    if (createdScheduleId) {
      await api('PATCH', `/schedules/${createdScheduleId}`, { auth: manager, body: { status: 'CANCELLED' } });
    }
    if (sessions.length) {
      await prisma.user_sessions.updateMany({
        where: { id: { in: sessions.map((s) => BigInt(s.sessionId)) } },
        data: { revoked_at: new Date() },
      });
    }

    const failed = results.filter((r) => !r.ok).length;
    console.log(`\nSUMMARY: ${results.length - failed}/${results.length} checks passed, ${failed} failed.`);
    if (createdScheduleId) console.log(`Test schedule ${createdScheduleId} (${createdScheduleDate}) left in CANCELLED state; bookings cancelled; sessions revoked.`);
    await prisma.$disconnect();
    process.exit(failed > 0 ? 1 : 0);
  }
}

main().catch(async (error) => {
  console.error('E2E RUN ERROR:', error);
  try {
    if (sessions.length) {
      await prisma.user_sessions.updateMany({
        where: { id: { in: sessions.map((s) => BigInt(s.sessionId)) } },
        data: { revoked_at: new Date() },
      });
    }
    await prisma.$disconnect();
  } catch {}
  process.exit(2);
});
