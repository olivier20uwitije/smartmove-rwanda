import crypto from 'node:crypto';
import { prisma } from '../src/config/database.js';
import { env } from '../src/config/env.js';
import { signAccessToken, hashToken, getTokenExpiry } from '../src/utils/generateToken.js';

const BASE = `http://localhost:${env.PORT || 5000}/api`;
const SHARED_SECRET = env.PAYMENT_WEBHOOK_SECRET;
const CARD_SECRET = 'card-webhook-secret-e2e';
const CARD_SIGNATURE_HEADER = 'x-card-signature';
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

function hmac(secret, body, timestamp = null) {
  const payload = timestamp ? `${timestamp}.${body}` : body;
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

async function saveSetting(auth, payload) {
  return api('PUT', '/company-payment-settings', { auth, body: payload });
}

async function createBooking(seatId, name) {
  const hold = await api('POST', '/bookings/seat-holds', {
    auth: passenger,
    body: { scheduleId, seatId },
  });
  if (hold.status !== 201) return { hold };
  const created = await api('POST', '/bookings', {
    auth: passenger,
    body: {
      scheduleId,
      contactPhone: '0788000000',
      passengers: [{ passengerName: name, passengerPhone: '0788111111', seatId }],
    },
  });
  const booking = dataOf(created)?.booking;
  if (Number.isFinite(booking?.id)) createdBookingIds.push(Number(booking.id));
  return { hold, created, booking, tickets: dataOf(created)?.tickets || [] };
}

const passenger = await mint('passenger@example.test');
const owner = await mint('owner@smartmove.test', 1);
const manager = await mint('manager@smartmove.test', 1);
const owner5 = await mint('kamana@gmail.com', 5);
const superadmin = await mint('superadmin@smartmove.test');

const createdBookingIds = [];
let schedule = null;
let scheduleId = null;

async function main() {
  let scheduleRes = null;
  let isoDate = null;
  for (let attempt = 0; attempt < 7 && !scheduleId; attempt += 1) {
    const departure = new Date();
    departure.setDate(departure.getDate() + 27 + attempt);
    departure.setHours(9 + attempt, 0, 0, 0);
    const arrival = new Date(departure);
    arrival.setHours(departure.getHours() + 3, 30, 0, 0);
    isoDate = `${departure.getFullYear()}-${pad(departure.getMonth() + 1)}-${pad(departure.getDate())}`;
    scheduleRes = await api('POST', '/schedules', {
      auth: manager,
      body: {
        routeId: 1,
        busId: 4,
        driverId: 2,
        departureTime: departure.toISOString(),
        arrivalTime: arrival.toISOString(),
        basePrice: 6000,
        vipPrice: 9000,
      },
    });
    schedule = dataOf(scheduleRes);
    scheduleId = schedule?.id || null;
  }
  record('manager publishes a schedule for payment tests', scheduleRes?.status === 201 && Boolean(scheduleId), `status=${scheduleRes?.status} schedule=${scheduleId} date=${isoDate}`);

  if (!scheduleId) throw new Error('Could not create the payment test schedule');

  const seatsRes = await api('GET', `/bookings/schedules/${scheduleId}/seats`, { auth: passenger });
  const available = (dataOf(seatsRes)?.seats || []).filter((s) => s.status === 'AVAILABLE');
  record('seat inventory is available for payment tests', seatsRes.status === 200 && available.length >= 7, `available=${available.length}`);
  if (available.length < 7) throw new Error('Not enough seats for payment tests');
  const seats = available.slice(0, 7);

  const mtn = await saveSetting(owner, {
    provider: 'MTN_MOMO',
    environment: 'SANDBOX',
    displayName: 'MTN Sandbox',
    enabled: true,
    rotate: true,
    credentials: {
      subscriptionKey: 'mtn-sub-e2e',
      apiUser: 'mtn-user-e2e',
      apiKey: 'mtn-key-e2e',
      targetEnvironment: 'sandbox',
      currency: 'RWF',
    },
  });
  record('owner saves MTN MoMo sandbox settings', mtn.status === 200 && dataOf(mtn)?.status === 'ACTIVE' && dataOf(mtn)?.hasCredentials === true, `status=${mtn.status} providerStatus=${dataOf(mtn)?.status}`);
  const mtnSerialized = JSON.stringify(mtn.body || {});
  record('MTN save response does not leak credentials', !mtnSerialized.includes('mtn-key-e2e') && !mtnSerialized.includes('mtn-sub-e2e'), 'no plaintext secret in response');

  const card = await saveSetting(owner, {
    provider: 'CARD',
    environment: 'SANDBOX',
    displayName: 'Card Sandbox',
    enabled: true,
    rotate: true,
    credentials: {
      merchantId: 'card-merchant-e2e',
      apiKey: 'card-api-key-e2e',
      currency: 'RWF',
      webhookSecret: CARD_SECRET,
      signatureHeader: CARD_SIGNATURE_HEADER,
    },
  });
  record('owner saves card sandbox settings with webhook secret', card.status === 200 && dataOf(card)?.status === 'ACTIVE', `status=${card.status} providerStatus=${dataOf(card)?.status}`);
  const cardSerialized = JSON.stringify(card.body || {});
  record('card save response masks webhook and API secrets', !cardSerialized.includes(CARD_SECRET) && !cardSerialized.includes('card-api-key-e2e') && cardSerialized.includes('merchantId'), 'secrets masked');

  const stored = await prisma.company_payment_settings.findFirst({
    where: { company_id: BigInt(1), provider: 'CARD', environment: 'SANDBOX' },
    select: { config_encrypted: true, config_preview: true },
  });
  record('card credentials are encrypted at rest', Boolean(stored?.config_encrypted?.startsWith('v1:')) && !String(stored?.config_encrypted).includes(CARD_SECRET) && !String(stored?.config_preview).includes(CARD_SECRET), 'AES-GCM ciphertext only');

  const cardTest = await api('POST', '/company-payment-settings/test', {
    auth: owner,
    body: { provider: 'CARD', environment: 'SANDBOX' },
  });
  record('owner can test the card provider connection', cardTest.status === 200 && dataOf(cardTest)?.ok === true, `status=${cardTest.status}`);

  const crossCompanySettings = await api('GET', '/company-payment-settings?companyId=1', { auth: owner5 });
  record('other company cannot read company 1 payment settings', crossCompanySettings.status === 403, `status=${crossCompanySettings.status}`);

  const passengerSettings = await api('GET', '/company-payment-settings', { auth: passenger });
  record('passenger cannot read company payment settings', passengerSettings.status === 403, `status=${passengerSettings.status}`);

  const globalSettings = await api('GET', '/company-payment-settings?companyId=1', { auth: superadmin });
  record('super admin can read a selected company settings', globalSettings.status === 200 && dataOf(globalSettings)?.companyId === 1, `status=${globalSettings.status}`);

  const bank = await saveSetting(owner, {
    provider: 'BANK_OF_KIGALI',
    environment: 'SANDBOX',
    enabled: true,
    rotate: true,
    credentials: { clientId: 'bk-client-e2e', clientSecret: 'bk-secret-e2e', merchantId: 'bk-merchant-e2e' },
  });
  record('owner can save bank settings', bank.status === 200, `status=${bank.status}`);
  const revoked = await api('POST', '/company-payment-settings/revoke', {
    auth: owner,
    body: { provider: 'BANK_OF_KIGALI', environment: 'SANDBOX' },
  });
  record('owner can revoke bank credentials', revoked.status === 200 && dataOf(revoked)?.hasCredentials === false && dataOf(revoked)?.status === 'DISABLED', `status=${revoked.status}`);

  const disabledCard = await api('PATCH', '/company-payment-settings/enabled', {
    auth: owner,
    body: { provider: 'CARD', environment: 'SANDBOX', enabled: false },
  });
  record('owner can disable a provider', disabledCard.status === 200 && dataOf(disabledCard)?.enabled === false, `status=${disabledCard.status}`);
  const enabledCard = await api('PATCH', '/company-payment-settings/enabled', {
    auth: owner,
    body: { provider: 'CARD', environment: 'SANDBOX', enabled: true },
  });
  record('owner can re-enable a provider', enabledCard.status === 200 && dataOf(enabledCard)?.enabled === true, `status=${enabledCard.status}`);

  const bookingA = await createBooking(seats[0].id, 'Webhook Passenger');
  record('booking created for webhook lifecycle', bookingA.created?.status === 201 && Boolean(bookingA.booking?.id), `status=${bookingA.created?.status} booking=${bookingA.booking?.id}`);

  const methodsA = await api('GET', `/payments/bookings/${bookingA.booking.id}/methods`, { auth: passenger });
  const methodList = dataOf(methodsA)?.methods || [];
  record('booking payment methods reflect company configuration', methodsA.status === 200 && methodList.some((m) => m.method === 'MTN_MOMO') && methodList.some((m) => m.method === 'CARD') && methodList.some((m) => m.method === 'CASH'), `methods=${methodList.map((m) => m.method).join(',')}`);

  const idemKey = `e2e-${Date.now()}-${bookingA.booking.id}`;
  const initA1 = await api('POST', '/payments/initiate', {
    auth: passenger,
    headers: { 'Idempotency-Key': idemKey },
    body: { bookingId: bookingA.booking.id, method: 'MTN_MOMO', phone: '0788000000' },
  });
  const payA1 = dataOf(initA1)?.payment;
  record('passenger initiates an MTN sandbox payment', initA1.status === 201 && payA1?.status === 'PENDING' && payA1?.sandbox === true && payA1?.otpRequired === true, `status=${initA1.status} payment=${payA1?.id}`);

  const initA2 = await api('POST', '/payments/initiate', {
    auth: passenger,
    headers: { 'Idempotency-Key': idemKey },
    body: { bookingId: bookingA.booking.id, method: 'MTN_MOMO', phone: '0788000000' },
  });
  record('idempotency key reuses the pending payment', initA2.status === 201 && dataOf(initA2)?.reused === true && dataOf(initA2)?.payment?.id === payA1?.id, `reused=${dataOf(initA2)?.reused} payment=${dataOf(initA2)?.payment?.id}`);

  const noSecret = await api('POST', '/payments/webhook/confirm', {
    body: { provider: 'MTN_MOMO', providerEventId: `A-none-${Date.now()}`, transactionRef: payA1.transactionRef, status: 'SUCCESS' },
  });
  record('webhook without a shared secret is rejected', noSecret.status === 401, `status=${noSecret.status}`);

  const wrongSecret = await api('POST', '/payments/webhook/confirm', {
    headers: { 'x-smartmove-webhook-secret': 'definitely-wrong' },
    body: { provider: 'MTN_MOMO', providerEventId: `A-wrong-${Date.now()}`, transactionRef: payA1.transactionRef, status: 'SUCCESS' },
  });
  record('webhook with a wrong shared secret is rejected', wrongSecret.status === 401, `status=${wrongSecret.status}`);

  const pendingEventId = `A-pending-${Date.now()}`;
  const pendingEvent = await api('POST', '/payments/webhook/confirm', {
    headers: { 'x-smartmove-webhook-secret': SHARED_SECRET },
    body: { provider: 'MTN_MOMO', providerEventId: pendingEventId, transactionRef: payA1.transactionRef, status: 'PENDING' },
  });
  record('signed PENDING webhook is processed', pendingEvent.status === 200 && dataOf(pendingEvent)?.status === 'PENDING', `status=${pendingEvent.status}`);

  const failedEvent = await api('POST', '/payments/webhook/confirm', {
    headers: { 'x-smartmove-webhook-secret': SHARED_SECRET },
    body: { provider: 'MTN_MOMO', providerEventId: `A-failed-${Date.now()}`, transactionRef: payA1.transactionRef, status: 'FAILED' },
  });
  record('signed FAILED webhook marks the payment failed', failedEvent.status === 200 && dataOf(failedEvent)?.status === 'FAILED', `status=${failedEvent.status}`);

  const initA3 = await api('POST', '/payments/initiate', {
    auth: passenger,
    headers: { 'Idempotency-Key': idemKey },
    body: { bookingId: bookingA.booking.id, method: 'MTN_MOMO', phone: '0788000000' },
  });
  const payA3 = dataOf(initA3)?.payment;
  record('failed payment can be retried with the same idempotency key', initA3.status === 201 && dataOf(initA3)?.reused === false && payA3?.id !== payA1?.id && payA3?.status === 'PENDING', `status=${initA3.status} old=${payA1?.id} new=${payA3?.id}`);

  const successEventId = `A-success-${Date.now()}`;
  const successEvent = await api('POST', '/payments/webhook/confirm', {
    headers: { 'x-smartmove-webhook-secret': SHARED_SECRET },
    body: {
      provider: 'MTN_MOMO',
      providerEventId: successEventId,
      transactionRef: payA3.transactionRef,
      status: 'SUCCESS',
      amount: payA3.amount,
      paidAt: new Date().toISOString(),
    },
  });
  record('signed SUCCESS webhook confirms the payment', successEvent.status === 200 && dataOf(successEvent)?.status === 'SUCCESS', `status=${successEvent.status}`);

  const statusA = await api('GET', `/payments/${payA3.id}`, { auth: passenger });
  record('payment status and booking status are confirmed', statusA.status === 200 && dataOf(statusA)?.status === 'SUCCESS' && dataOf(statusA)?.bookingStatus === 'CONFIRMED', `payment=${dataOf(statusA)?.status} booking=${dataOf(statusA)?.bookingStatus}`);

  const duplicate = await api('POST', '/payments/webhook/confirm', {
    headers: { 'x-smartmove-webhook-secret': SHARED_SECRET },
    body: { provider: 'MTN_MOMO', providerEventId: successEventId, transactionRef: payA3.transactionRef, status: 'SUCCESS', amount: payA3.amount },
  });
  record('duplicate webhook event is idempotent', duplicate.status === 200 && dataOf(duplicate)?.duplicate === true, `duplicate=${dataOf(duplicate)?.duplicate}`);

  const lateFailure = await api('POST', '/payments/webhook/confirm', {
    headers: { 'x-smartmove-webhook-secret': SHARED_SECRET },
    body: { provider: 'MTN_MOMO', providerEventId: `A-late-${Date.now()}`, transactionRef: payA3.transactionRef, status: 'FAILED' },
  });
  const latePayment = await prisma.payments.findUnique({ where: { id: BigInt(payA3.id) }, select: { status: true, failure_reason: true } });
  record('late provider failure does not downgrade a successful payment', lateFailure.status === 200 && latePayment?.status === 'SUCCESS' && !latePayment?.failure_reason, `status=${latePayment?.status}`);

  const confirmedPaymentEvent = await prisma.payment_webhook_events.findUnique({
    where: { provider_provider_event_id: { provider: 'MTN_MOMO', provider_event_id: successEventId } },
    select: { signature_valid: true, processing_status: true, payment_id: true, event_type: true },
  });
  record('webhook events store verification and payment linkage', confirmedPaymentEvent?.signature_valid === true && confirmedPaymentEvent?.processing_status === 'PROCESSED' && confirmedPaymentEvent?.event_type === 'SUCCESS' && String(confirmedPaymentEvent?.payment_id) === String(payA3.id), 'event persisted');

  const reinitConfirmed = await api('POST', '/payments/initiate', {
    auth: passenger,
    headers: { 'Idempotency-Key': `e2e-after-${Date.now()}` },
    body: { bookingId: bookingA.booking.id, method: 'MTN_MOMO', phone: '0788000000' },
  });
  record('confirmed booking cannot start another payment', reinitConfirmed.status === 409, `status=${reinitConfirmed.status}`);

  const bookingB = await createBooking(seats[1].id, 'Competing Passenger');
  const initB_mtn = await api('POST', '/payments/initiate', { auth: passenger, body: { bookingId: bookingB.booking.id, method: 'MTN_MOMO', phone: '0788000000' } });
  const initB_card = await api('POST', '/payments/initiate', { auth: passenger, body: { bookingId: bookingB.booking.id, method: 'CARD' } });
  const mtnB = dataOf(initB_mtn)?.payment;
  const cardB = dataOf(initB_card)?.payment;
  record('two providers can hold pending payments for one booking', initB_mtn.status === 201 && initB_card.status === 201 && mtnB?.id !== cardB?.id, `mtn=${mtnB?.id} card=${cardB?.id}`);

  const badCardHmacBody = JSON.stringify({ provider: 'CARD', providerEventId: `B-badhmac-${Date.now()}`, transactionRef: cardB.transactionRef, status: 'SUCCESS', amount: cardB.amount });
  const badCardHmac = await fetch(`${BASE}/payments/webhook/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', [CARD_SIGNATURE_HEADER]: 'deadbeef' },
    body: badCardHmacBody,
  });
  record('card webhook with an invalid HMAC is rejected', badCardHmac.status === 401, `status=${badCardHmac.status}`);

  const mtnSuccessB = await api('POST', '/payments/webhook/confirm', {
    headers: { 'x-smartmove-webhook-secret': SHARED_SECRET },
    body: { provider: 'MTN_MOMO', providerEventId: `B-mtn-${Date.now()}`, transactionRef: mtnB.transactionRef, status: 'SUCCESS', amount: mtnB.amount },
  });
  record('first successful provider confirms the booking', mtnSuccessB.status === 200 && dataOf(mtnSuccessB)?.status === 'SUCCESS', `status=${mtnSuccessB.status}`);

  const cardCompetingBody = JSON.stringify({ provider: 'CARD', providerEventId: `B-compete-${Date.now()}`, transactionRef: cardB.transactionRef, status: 'SUCCESS', amount: cardB.amount });
  const cardCompeting = await fetch(`${BASE}/payments/webhook/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', [CARD_SIGNATURE_HEADER]: hmac(CARD_SECRET, cardCompetingBody) },
    body: cardCompetingBody,
  });
  record('second provider cannot confirm a booking twice', cardCompeting.status === 409, `status=${cardCompeting.status}`);

  const bookingC = await createBooking(seats[2].id, 'HMAC Passenger');
  const initC = await api('POST', '/payments/initiate', { auth: passenger, body: { bookingId: bookingC.booking.id, method: 'CARD' } });
  const payC = dataOf(initC)?.payment;
  record('card sandbox payment initiates', initC.status === 201 && payC?.provider === 'CARD' && payC?.status === 'PENDING', `status=${initC.status} provider=${payC?.provider}`);

  const mismatchBody = JSON.stringify({ provider: 'CARD', providerEventId: `C-amount-${Date.now()}`, transactionRef: payC.transactionRef, status: 'SUCCESS', amount: payC.amount - 1 });
  const mismatchRes = await fetch(`${BASE}/payments/webhook/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', [CARD_SIGNATURE_HEADER]: hmac(CARD_SECRET, mismatchBody) },
    body: mismatchBody,
  });
  record('signed card webhook rejects an amount mismatch', mismatchRes.status === 409, `status=${mismatchRes.status}`);

  const timestamp = Math.floor(Date.now() / 1000);
  const cardSuccessPayload = JSON.stringify({ provider: 'CARD', providerEventId: `C-success-${Date.now()}`, transactionRef: payC.transactionRef, status: 'SUCCESS', amount: payC.amount });
  const cardSuccess = await fetch(`${BASE}/payments/webhook/confirm`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      [CARD_SIGNATURE_HEADER]: hmac(CARD_SECRET, cardSuccessPayload, timestamp),
      [`${CARD_SIGNATURE_HEADER}-timestamp`]: String(timestamp),
    },
    body: cardSuccessPayload,
  });
  record('timestamped card HMAC confirms the payment', cardSuccess.status === 200, `status=${cardSuccess.status}`);

  const staleTimestamp = timestamp - (env.PAYMENT_WEBHOOK_TOLERANCE_SECONDS + 120);
  const bookingCStatus = await api('GET', `/payments/${payC.id}`, { auth: passenger });
  record('card HMAC payment marked the booking confirmed', bookingCStatus.status === 200 && dataOf(bookingCStatus)?.bookingStatus === 'CONFIRMED', `booking=${dataOf(bookingCStatus)?.bookingStatus}`);

  const stalePayload = JSON.stringify({ provider: 'CARD', providerEventId: `C-stale-${Date.now()}`, transactionRef: payC.transactionRef, status: 'FAILED' });
  const staleRes = await fetch(`${BASE}/payments/webhook/confirm`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      [CARD_SIGNATURE_HEADER]: hmac(CARD_SECRET, stalePayload, staleTimestamp),
      [`${CARD_SIGNATURE_HEADER}-timestamp`]: String(staleTimestamp),
    },
    body: stalePayload,
  });
  record('card webhook rejects a stale timestamp', staleRes.status === 401, `status=${staleRes.status}`);

  const bookingD = await createBooking(seats[3].id, 'OTP Passenger');
  const initD = await api('POST', '/payments/initiate', { auth: passenger, body: { bookingId: bookingD.booking.id, method: 'MTN_MOMO', phone: '0788000000' } });
  const payD = dataOf(initD)?.payment;
  const otpRequest = await api('POST', '/otp/request', { auth: passenger, body: { purpose: 'PAYMENT_CONFIRMATION', paymentId: payD.id } });
  const otp = dataOf(otpRequest);
  record('passenger requests a payment OTP', otpRequest.status === 200 && /^\d{6}$/.test(String(otp?.previewCode || '')) && otp?.channel === 'EMAIL', `status=${otpRequest.status} delivered=${otp?.delivered}`);

  const wrongCode = otp?.previewCode === '000000' ? '111111' : '000000';
  const wrongOtp = await api('POST', `/payments/${payD.id}/verify-otp`, { auth: passenger, body: { code: wrongCode } });
  record('incorrect payment OTP is rejected', wrongOtp.status === 400, `status=${wrongOtp.status}`);

  const rightOtp = await api('POST', `/payments/${payD.id}/verify-otp`, { auth: passenger, body: { code: otp.previewCode } });
  record('correct payment OTP confirms the sandbox payment', rightOtp.status === 200 && dataOf(rightOtp)?.status === 'SUCCESS', `status=${rightOtp.status}`);

  const otpStatus = await api('GET', `/payments/${payD.id}`, { auth: passenger });
  record('OTP-confirmed booking is CONFIRMED', otpStatus.status === 200 && dataOf(otpStatus)?.status === 'SUCCESS' && dataOf(otpStatus)?.bookingStatus === 'CONFIRMED', `payment=${dataOf(otpStatus)?.status} booking=${dataOf(otpStatus)?.bookingStatus}`);

  const replayOtp = await api('POST', `/payments/${payD.id}/verify-otp`, { auth: passenger, body: { code: otp.previewCode } });
  record('used OTP cannot be replayed', replayOtp.status !== 200, `status=${replayOtp.status}`);

  const bookingE = await createBooking(seats[4].id, 'Unconfigured Passenger');
  const initE = await api('POST', '/payments/initiate', { auth: passenger, body: { bookingId: bookingE.booking.id, method: 'AIRTEL_MONEY', phone: '0788000000' } });
  record('unconfigured provider is rejected', initE.status === 409, `status=${initE.status}`);
  const orphanPending = await prisma.payments.count({ where: { booking_id: BigInt(bookingE.booking.id), status: 'PENDING' } });
  record('rejected provider leaves no pending payment', orphanPending === 0, `pending=${orphanPending}`);

  const bookingF = await createBooking(seats[5].id, 'Cash Passenger');
  const initF = await api('POST', '/payments/initiate', { auth: passenger, body: { bookingId: bookingF.booking.id, method: 'CASH' } });
  const payF = dataOf(initF)?.payment;
  record('passenger initiates a cash payment', initF.status === 201 && payF?.method === 'CASH' && payF?.status === 'PENDING', `status=${initF.status} payment=${payF?.id}`);

  const wrongCompanyCash = await api('POST', '/payments/cash/confirm', { auth: owner5, body: { paymentId: payF.id, note: 'wrong company' } });
  record('other company cannot confirm cash', wrongCompanyCash.status === 403, `status=${wrongCompanyCash.status}`);

  const cashConfirm = await api('POST', '/payments/cash/confirm', { auth: manager, body: { paymentId: payF.id, note: 'Received at counter' } });
  record('company staff confirms cash receipt', cashConfirm.status === 200 && dataOf(cashConfirm)?.already === false, `status=${cashConfirm.status}`);

  const cashAgain = await api('POST', '/payments/cash/confirm', { auth: manager, body: { paymentId: payF.id } });
  record('cash confirmation is idempotent', cashAgain.status === 200 && dataOf(cashAgain)?.already === true, `status=${cashAgain.status}`);

  const owner5Status = await api('GET', `/payments/${payF.id}`, { auth: owner5 });
  record('other company cannot read payment status', owner5Status.status === 403, `status=${owner5Status.status}`);

  const owner5Methods = await api('GET', `/payments/bookings/${bookingF.booking.id}/methods`, { auth: owner5 });
  record('other company cannot read booking payment methods', owner5Methods.status === 403, `status=${owner5Methods.status}`);

  const auditRows = await prisma.audit_logs.count({
    where: {
      action: {
        in: [
          'PAYMENT_SETTINGS_CREATED',
          'PAYMENT_SETTINGS_UPDATED',
          'PAYMENT_SETTINGS_ENABLED',
          'PAYMENT_SETTINGS_DISABLED',
          'PAYMENT_SETTINGS_CREDENTIALS_REVOKED',
          'PAYMENT_SETTINGS_CONNECTION_TESTED',
          'PAYMENT_INITIATED',
          'PAYMENT_WEBHOOK_CONFIRMED',
          'PAYMENT_WEBHOOK_FAILED',
          'PAYMENT_SANDBOX_CONFIRMED',
          'PAYMENT_CASH_CONFIRMED',
          'OTP_REQUESTED',
          'OTP_VERIFIED',
          'OTP_VERIFICATION_FAILED',
        ],
      },
    },
  });
  record('payment and OTP actions are audited', auditRows >= 10, `auditRows=${auditRows}`);

  console.log(`\nTest schedule ${scheduleId} (${isoDate}) used for payment checks.`);
}

try {
  await main();
} catch (error) {
  console.error('E2E RUN ERROR:', error);
  record('payment test run completes without an unexpected error', false, error.message);
} finally {
  for (const id of createdBookingIds) {
    const row = await prisma.bookings.findUnique({ where: { id: BigInt(id) }, select: { status: true } });
    if (row && !['CANCELLED', 'REFUNDED', 'COMPLETED'].includes(row.status)) {
      await api('POST', `/bookings/${id}/cancel`, { auth: passenger, body: { reason: 'Payment integration test cleanup' } });
    }
  }
  if (scheduleId) {
    await api('PATCH', `/schedules/${scheduleId}`, { auth: manager, body: { status: 'CANCELLED' } });
  }
  if (sessions.length) {
    await prisma.user_sessions.updateMany({
      where: { id: { in: sessions.map((s) => BigInt(s.sessionId)) } },
      data: { revoked_at: new Date() },
    });
  }

  const failed = results.filter((r) => !r.ok).length;
  console.log(`\nSUMMARY: ${results.length - failed}/${results.length} checks passed, ${failed} failed.`);
  await prisma.$disconnect();
  process.exit(failed > 0 ? 1 : 0);
}
