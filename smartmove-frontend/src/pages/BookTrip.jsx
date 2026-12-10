import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { ArrowLeft, Armchair, Bus, CalendarDays, CheckCircle2, Clock, CreditCard, MapPin, ShieldCheck, Ticket, User } from 'lucide-react';
import Container from '../components/common/Container';
import Button from '../components/common/Button';
import Input from '../components/common/Input';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorMessage from '../components/common/ErrorMessage';
import Badge from '../components/common/Badge';
import useAuth from '../hooks/useAuth';
import * as bookingService from '../services/booking.service';
import * as paymentService from '../services/payment.service';
import { formatCurrency, formatDateTime } from '../utils/format';
import { BUS_IMAGES } from '../utils/busImages';
import '../styles/pages/book-trip.css';

const STEPS = ['Select seats', 'Passenger details', 'Confirm & pay', 'Done'];

const FALLBACK_METHODS = [
  { method: 'MTN_MOMO', provider: 'MTN_MOMO', label: 'MTN MoMo', requiresPhone: true, requiresOtp: true },
  { method: 'AIRTEL_MONEY', provider: 'AIRTEL_MONEY', label: 'Airtel Money', requiresPhone: true, requiresOtp: true },
  { method: 'BANK_TRANSFER', provider: 'BANK_OF_KIGALI', label: 'Bank transfer', requiresPhone: false, requiresOtp: true },
  { method: 'CARD', provider: 'CARD', label: 'Card', requiresPhone: false, requiresOtp: true },
  { method: 'CASH', provider: 'CASH', label: 'Cash (at agent)', requiresPhone: false, requiresOtp: false },
];

function seatClass(seat, selected) {
  if (seat.status === 'BOOKED' || seat.status === 'BOARDED') return 'bg-slate-200 text-slate-400 cursor-not-allowed';
  if (seat.status === 'HELD' && !seat.heldByMe) return 'bg-amber-100 text-amber-500 cursor-not-allowed';
  if (selected) return 'bg-[#ff6a00] text-white ring-2 ring-orange-200';
  if (seat.seatType === 'VIP') return 'bg-violet-50 text-violet-700 hover:bg-violet-100 border border-violet-200';
  return 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200';
}

export default function BookTrip() {
  const { scheduleId } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [schedule, setSchedule] = useState(null);
  const [seats, setSeats] = useState([]);
  const [selectedSeatIds, setSelectedSeatIds] = useState([]);
  const [holdTokens, setHoldTokens] = useState({});
  const [passengers, setPassengers] = useState({});
  const [busySeat, setBusySeat] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [bookingResult, setBookingResult] = useState(null);
  const [paymentResult, setPaymentResult] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('MTN_MOMO');
  const [paymentPhone, setPaymentPhone] = useState(user?.phone || '');
  const [paymentMethods, setPaymentMethods] = useState(null);
  const [methodsLoading, setMethodsLoading] = useState(false);
  const [otpInfo, setOtpInfo] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);

  const loadSeats = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const data = await bookingService.getScheduleSeats(scheduleId);
      setSchedule(data.schedule);
      setSeats(Array.isArray(data.seats) ? data.seats : []);
      setSelectedSeatIds((current) => current.filter((id) => (data.seats || []).some((s) => s.id === id && (s.status === 'AVAILABLE' || s.heldByMe || current.includes(s.id)))));
    } catch (e) { setError(e.message || 'Failed to load seats'); }
    finally { setLoading(false); }
  }, [scheduleId]);

  useEffect(() => { if (isAuthenticated) loadSeats(); }, [loadSeats, isAuthenticated]);
  useEffect(() => { if (user?.phone && !paymentPhone) setPaymentPhone(user.phone); }, [user?.phone, paymentPhone]);

  const selectedSeats = useMemo(() => seats.filter((s) => selectedSeatIds.includes(s.id)), [seats, selectedSeatIds]);
  const total = useMemo(() => selectedSeats.reduce((sum, s) => sum + Number(s.seatType === 'VIP' ? (schedule?.vipPrice ?? schedule?.basePrice ?? 0) : (schedule?.basePrice ?? 0)), 0), [selectedSeats, schedule]);

  async function toggleSeat(seat) {
    if (busySeat) return;
    const isSelected = selectedSeatIds.includes(seat.id);
    if (!isSelected && (seat.status === 'BOOKED' || seat.status === 'BOARDED' || (seat.status === 'HELD' && !seat.heldByMe))) return;
    setBusySeat(seat.id); setError('');
    try {
      if (isSelected) {
        const token = holdTokens[seat.id];
        if (token) await bookingService.releaseSeatHold({ holdToken: token }).catch(() => {});
        setSelectedSeatIds((ids) => ids.filter((id) => id !== seat.id));
        setHoldTokens((m) => { const n = { ...m }; delete n[seat.id]; return n; });
      } else {
        const hold = await bookingService.createSeatHold({ scheduleId: Number(scheduleId), seatId: seat.id });
        setHoldTokens((m) => ({ ...m, [seat.id]: hold.holdToken }));
        setSelectedSeatIds((ids) => [...ids, seat.id]);
        setPassengers((p) => ({
          ...p,
          [seat.id]: p[seat.id] || { passengerName: selectedSeatIds.length === 0 ? (user?.fullName || '') : '', passengerPhone: selectedSeatIds.length === 0 ? (user?.phone || '') : '', passengerIdNumber: '', seatId: seat.id },
        }));
      }
    } catch (e) { setError(e.message || 'Could not reserve seat'); await loadSeats(); }
    finally { setBusySeat(null); }
  }

  function updatePassenger(seatId, field, value) { setPassengers((p) => ({ ...p, [seatId]: { ...(p[seatId] || { seatId }), [field]: value } })); }
  function canProceedDetails() { return selectedSeatIds.length > 0; }
  function canProceedConfirm() { return selectedSeatIds.every((id) => { const p = passengers[id]; return p && String(p.passengerName || '').trim().length >= 2; }); }

  async function loadPaymentMethods(bookingId) {
    setMethodsLoading(true);
    try {
      const data = await paymentService.getBookingPaymentMethods(bookingId);
      const list = Array.isArray(data?.methods) && data.methods.length > 0 ? data.methods : FALLBACK_METHODS;
      setPaymentMethods(list);
      setPaymentMethod((current) => (list.some((item) => item.method === current) ? current : list[0].method));
    } catch { setPaymentMethods(FALLBACK_METHODS); }
    finally { setMethodsLoading(false); }
  }

  async function submitBooking() {
    setSubmitting(true); setError('');
    try {
      const payload = { scheduleId: Number(scheduleId), passengers: selectedSeatIds.map((id) => ({ seatId: id, passengerName: String(passengers[id]?.passengerName || '').trim(), passengerPhone: String(passengers[id]?.passengerPhone || '').trim() || null, passengerIdNumber: String(passengers[id]?.passengerIdNumber || '').trim() || null })) };
      const result = await bookingService.createBooking(payload);
      setBookingResult(result); setPaymentResult(null); setOtpInfo(null); setOtpCode(''); setStep(3); await loadPaymentMethods(result.booking.id);
    } catch (e) { setError(e.message || 'Booking failed. Please review your selection.'); await loadSeats(); }
    finally { setSubmitting(false); }
  }

  const methodOptions = paymentMethods || FALLBACK_METHODS;
  const selectedMethod = methodOptions.find((item) => item.method === paymentMethod) || methodOptions[0];
  const methodNeedsPhone = Boolean(selectedMethod?.requiresPhone);

  async function payNow() {
    if (!bookingResult?.booking?.id) return;
    if (methodNeedsPhone && !String(paymentPhone || '').trim()) { setError('Enter the mobile money phone number to continue.'); return; }
    setSubmitting(true); setError('');
    try {
      const res = await paymentService.initiatePayment({ bookingId: bookingResult.booking.id, method: paymentMethod, phone: methodNeedsPhone ? paymentPhone.trim() : undefined }, { idempotencyKey: `booking-${bookingResult.booking.id}-${paymentMethod}` });
      setPaymentResult(res); setOtpInfo(null); setOtpCode('');
    } catch (e) { setError(e.message || 'Payment could not be initiated.'); }
    finally { setSubmitting(false); }
  }

  async function requestPaymentCode() {
    if (!paymentResult?.payment?.id) return;
    setOtpBusy(true); setError('');
    try { const data = await paymentService.requestPaymentOtp(paymentResult.payment.id); setOtpInfo(data); if (data?.previewCode) setOtpCode(data.previewCode); }
    catch (e) { setError(e.message || 'Could not send a verification code.'); }
    finally { setOtpBusy(false); }
  }

  async function confirmPaymentCode() {
    if (!paymentResult?.payment?.id) return;
    if (!/^\d{6}$/.test(String(otpCode).trim())) { setError('Enter the 6-digit verification code.'); return; }
    setOtpBusy(true); setError('');
    try {
      await paymentService.verifyPaymentOtp(paymentResult.payment.id, String(otpCode).trim());
      const status = await paymentService.getPaymentStatus(paymentResult.payment.id).catch(() => null);
      setPaymentResult((current) => ({ ...(current || {}), payment: { ...(current?.payment || {}), ...(status || {}), status: status?.status || 'SUCCESS' }, nextStep: status?.nextStep || 'Payment confirmed. Your ticket is ready.' }));
    } catch (e) { setError(e.message || 'Verification failed.'); }
    finally { setOtpBusy(false); }
  }

  async function checkPaymentStatus() {
    if (!paymentResult?.payment?.id) return;
    setStatusBusy(true); setError('');
    try {
      const status = await paymentService.getPaymentStatus(paymentResult.payment.id);
      setPaymentResult((current) => ({ ...(current || {}), payment: { ...(current?.payment || {}), ...status }, nextStep: status?.nextStep || current?.nextStep }));
    } catch (e) { setError(e.message || 'Could not refresh payment status.'); }
    finally { setStatusBusy(false); }
  }

  const currentPayment = paymentResult?.payment || null;
  const currentPaymentStatus = currentPayment?.status || null;
  const currentPaymentOtpRequired = Boolean(currentPayment?.otpRequired ?? currentPayment?.requiresOtp);

  if (!isAuthenticated) {
    return (
      <Container className="py-16">
        <div className="mx-auto max-w-lg rounded-2xl border border-primary-100 bg-white p-8 text-center shadow-card">
          <h1 className="font-display text-2xl font-bold text-primary-900">Sign in to book</h1>
          <p className="mt-2 text-sm text-primary-500">You need an account to reserve seats and receive your ticket.</p>
          <div className="mt-6 flex justify-center gap-3">
            <Button to={`/login?next=/book/${scheduleId}`}>Sign in</Button>
            <Button to="/register/passenger" variant="outline">Create account</Button>
          </div>
        </div>
      </Container>
    );
  }

  return (
    <div className="sm-book-trip">
      <div className="sm-book-trip__hero">
        <div className="sm-book-trip__hero-bg" aria-hidden="true">
          <img src={BUS_IMAGES.booking.src} alt={BUS_IMAGES.booking.alt} loading="eager" fetchpriority="high" decoding="async" />
          <div className="sm-book-trip__hero-overlay" />
        </div>
        <Container>
          <div className="sm-book-trip__hero-inner">
            <button type="button" onClick={() => navigate(-1)} className="sm-book-trip__back"><ArrowLeft className="h-4 w-4" />Back to trips</button>
            <p className="sm-book-trip__kicker">Book your trip</p>
            <h1 className="sm-book-trip__title">{schedule ? `${schedule.route.origin} to ${schedule.route.destination}` : 'Loading trip...'}</h1>
            {schedule && <p className="sm-book-trip__meta">{formatDateTime(schedule.departureTime)} · {schedule.bus.plateNumber} {schedule.bus.model ? `· ${schedule.bus.model}` : ''} · {schedule.route.company}</p>}
            <div className="sm-book-trip__steps">
              {STEPS.map((label, i) => <span key={label} className={`sm-book-trip__step ${i === step ? 'is-active' : i < step ? 'is-done' : 'is-todo'}`}>{i + 1}. {label}</span>)}
            </div>
          </div>
        </Container>
      </div>

      <Container className="sm-book-trip__body">
        {error && <div className="mb-4"><ErrorMessage message={error} onRetry={loadSeats} /></div>}
        {loading ? <LoadingSpinner label="Loading seats..." /> : !schedule ? <ErrorMessage message="Trip not found." /> : (
          <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
            <div className="sm-book-trip__panel p-5 sm:p-6">
              {step === 0 && (
                <div>
                  <h2 className="font-display text-lg font-bold text-primary-900">1. Choose your seat(s)</h2>
                  <p className="mt-1 text-sm text-primary-500">Select one seat per passenger. Held seats expire automatically.</p>
                  <div className="mt-4 flex flex-wrap gap-3 text-xs">
                    <span className="inline-flex items-center gap-2"><span className="h-4 w-4 rounded bg-emerald-50 border border-emerald-200" /> Available</span>
                    <span className="inline-flex items-center gap-2"><span className="h-4 w-4 rounded bg-violet-50 border border-violet-200" /> VIP</span>
                    <span className="inline-flex items-center gap-2"><span className="h-4 w-4 rounded bg-[#ff6a00]" /> Selected</span>
                    <span className="inline-flex items-center gap-2"><span className="h-4 w-4 rounded bg-amber-100" /> Held</span>
                    <span className="inline-flex items-center gap-2"><span className="h-4 w-4 rounded bg-slate-200" /> Booked</span>
                  </div>
                  <div className="mt-6 rounded-2xl bg-surface-muted p-4">
                    <div className="mx-auto max-w-md">
                      <div className="mb-4 flex justify-between text-xs font-semibold text-primary-400"><span>Front / Driver</span><span>Door</span></div>
                      <div className="grid grid-cols-4 gap-3">
                        {seats.map((seat) => {
                          const selected = selectedSeatIds.includes(seat.id);
                          const disabled = busySeat === seat.id || (seat.status === 'BOOKED' || seat.status === 'BOARDED' || (seat.status === 'HELD' && !seat.heldByMe));
                          return (
                            <button key={seat.id} type="button" disabled={disabled && !selected} onClick={() => toggleSeat(seat)} className={`flex h-12 items-center justify-center rounded-xl text-sm font-bold transition ${seatClass(seat, selected)} ${busySeat===seat.id ? 'opacity-60' : ''}`} title={`Seat ${seat.seatNumber} (${seat.seatType}) - ${seat.status}`}>
                              <span className="flex items-center gap-1"><Armchair className="h-3.5 w-3.5" />{seat.seatNumber}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                  <div className="mt-6 flex items-center justify-between gap-3">
                    <p className="text-sm text-primary-600">{selectedSeatIds.length} seat(s) selected</p>
                    <Button onClick={() => setStep(1)} disabled={!canProceedDetails()}>Continue</Button>
                  </div>
                </div>
              )}

              {step === 1 && (
                <div>
                  <h2 className="font-display text-lg font-bold text-primary-900">2. Passenger details</h2>
                  <p className="mt-1 text-sm text-primary-500">Enter details for each selected seat. The first passenger is prefilled from your account.</p>
                  <div className="mt-5 space-y-4">
                    {selectedSeats.map((seat, index) => (
                      <div key={seat.id} className="rounded-xl border border-primary-100 p-4">
                        <p className="text-sm font-bold text-primary-900">Passenger {index + 1} - Seat {seat.seatNumber} <span className="font-normal text-primary-500">({seat.seatType})</span></p>
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          <Input label="Full name *" value={passengers[seat.id]?.passengerName || ''} onChange={(e) => updatePassenger(seat.id, 'passengerName', e.target.value)} placeholder="Passenger full name" />
                          <Input label="Phone number" value={passengers[seat.id]?.passengerPhone || ''} onChange={(e) => updatePassenger(seat.id, 'passengerPhone', e.target.value)} placeholder="07..." />
                          <Input label="ID / Passport (optional)" value={passengers[seat.id]?.passengerIdNumber || ''} onChange={(e) => updatePassenger(seat.id, 'passengerIdNumber', e.target.value)} placeholder="Optional" />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-6 flex items-center justify-between gap-3">
                    <Button variant="outline" onClick={() => setStep(0)}>Back</Button>
                    <Button onClick={() => setStep(2)} disabled={!canProceedConfirm()}>Review booking</Button>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div>
                  <h2 className="font-display text-lg font-bold text-primary-900">3. Confirm and pay</h2>
                  <p className="mt-1 text-sm text-primary-500">Review your booking before confirming. Seats are reserved while you complete this step.</p>
                  <div className="mt-5 space-y-3 rounded-xl bg-surface-muted p-4 text-sm">
                    <div className="flex justify-between"><span className="text-primary-500">Route</span><span className="font-semibold text-primary-900">{schedule.route.origin} → {schedule.route.destination}</span></div>
                    <div className="flex justify-between"><span className="text-primary-500">Departure</span><span className="font-semibold text-primary-900">{formatDateTime(schedule.departureTime)}</span></div>
                    <div className="flex justify-between"><span className="text-primary-500">Company / Bus</span><span className="font-semibold text-primary-900">{schedule.route.company} · {schedule.bus.plateNumber}</span></div>
                    <div className="flex justify-between"><span className="text-primary-500">Seats</span><span className="font-semibold text-primary-900">{selectedSeats.map((s)=>s.seatNumber).join(', ')}</span></div>
                    <div className="border-t border-primary-200 pt-3 flex justify-between text-base"><span className="font-semibold text-primary-900">Total</span><span className="font-extrabold text-primary-900">{formatCurrency(total)}</span></div>
                  </div>
                  <div className="mt-5 space-y-2">
                    {selectedSeats.map((seat) => (
                      <div key={seat.id} className="flex items-center justify-between rounded-lg border border-primary-100 px-3 py-2 text-sm">
                        <span className="text-primary-700">Seat {seat.seatNumber} - {passengers[seat.id]?.passengerName}</span>
                        <span className="font-semibold text-primary-900">{formatCurrency(seat.seatType==='VIP' ? schedule.vipPrice : schedule.basePrice)}</span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-4 text-xs leading-5 text-primary-500">By confirming, you create a real booking. Your seat is only guaranteed after payment is confirmed.</p>
                  <div className="mt-6 flex items-center justify-between gap-3">
                    <Button variant="outline" onClick={() => setStep(1)}>Back</Button>
                    <Button onClick={submitBooking} disabled={submitting}>{submitting ? 'Creating booking...' : `Confirm booking (${formatCurrency(total)})`}</Button>
                  </div>
                </div>
              )}

              {step === 3 && bookingResult && (
                <div>
                  <div className="flex items-center gap-3 rounded-xl bg-emerald-50 p-4 text-emerald-800">
                    <CheckCircle2 className="h-6 w-6" />
                    <div>
                      <h2 className="font-display text-lg font-bold">Booking created</h2>
                      <p className="text-sm">Booking reference: <span className="font-bold">{bookingResult.booking.bookingRef}</span>. Complete payment to confirm your ticket.</p>
                    </div>
                  </div>
                  {methodsLoading ? (
                    <div className="mt-6 text-sm text-primary-500">Loading payment methods...</div>
                  ) : !paymentResult ? (
                    <div className="mt-6">
                      <h3 className="text-sm font-bold text-primary-900">Pay now</h3>
                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        {methodOptions.map((m) => (
                          <label key={m.method} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${paymentMethod===m.method?'border-[#ff6a00] bg-[#fff7f2]':'border-primary-100'}`}>
                            <input type="radio" name="paymentMethod" value={m.method} checked={paymentMethod===m.method} onChange={(e)=>setPaymentMethod(e.target.value)} className="mt-1" />
                            <span><span className="block text-sm font-semibold text-primary-900">{m.label}</span><span className="mt-0.5 block text-xs text-primary-500">{m.method === 'CASH' ? 'Confirmed by a company agent' : m.requiresOtp ? 'Verification code required' : 'Provider confirmation required'}</span></span>
                          </label>
                        ))}
                      </div>
                      {methodNeedsPhone && <div className="mt-4 max-w-sm"><Input label="Mobile money phone number" value={paymentPhone} onChange={(e)=>setPaymentPhone(e.target.value)} placeholder="07..." /></div>}
                      <div className="mt-6 flex flex-wrap gap-3">
                        <Button onClick={payNow} disabled={submitting}>{submitting ? 'Processing...' : `Pay ${formatCurrency(bookingResult.booking.totalAmount)}`}</Button>
                        <Button variant="outline" to="/dashboard/passenger/bookings">Pay later in My Bookings</Button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-6 rounded-xl border border-primary-100 bg-surface-muted p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display text-base font-bold text-primary-900">Payment status: {currentPaymentStatus || 'PENDING'}</h3>
                        {currentPayment?.sandbox && <Badge variant="sample">Sandbox</Badge>}
                      </div>
                      <p className="mt-2 text-sm text-primary-600">{paymentResult.nextStep}</p>
                      <p className="mt-2 text-xs text-primary-500">Transaction reference: {currentPayment?.transactionRef}</p>
                      {currentPaymentStatus === 'PENDING' && currentPaymentOtpRequired && (
                        <div className="mt-4 rounded-xl border border-primary-200 bg-white p-4">
                          <h4 className="text-sm font-bold text-primary-900">Verify this payment</h4>
                          <p className="mt-1 text-xs leading-5 text-primary-500">Enter the 6-digit code sent to your email. Never enter a mobile money or bank PIN.</p>
                          {otpInfo ? (
                            <div className="mt-3 space-y-3">
                              <p className="text-xs text-primary-500">Code sent to {otpInfo.destination}.</p>
                              {otpInfo.previewCode && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">Development preview code: <span className="font-mono font-bold">{otpInfo.previewCode}</span></p>}
                              <Input label="Verification code" value={otpCode} onChange={(e)=>setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6-digit code" inputMode="numeric" />
                              <div className="flex flex-wrap gap-2"><Button onClick={confirmPaymentCode} disabled={otpBusy}>{otpBusy ? 'Verifying...' : 'Confirm payment'}</Button><Button variant="outline" onClick={requestPaymentCode} disabled={otpBusy}>Resend code</Button></div>
                            </div>
                          ) : (
                            <Button className="mt-3" onClick={requestPaymentCode} disabled={otpBusy}>{otpBusy ? 'Sending...' : 'Send verification code'}</Button>
                          )}
                        </div>
                      )}
                      {currentPaymentStatus === 'PENDING' && !currentPaymentOtpRequired && <Button className="mt-4" variant="outline" onClick={checkPaymentStatus} disabled={statusBusy}>{statusBusy ? 'Checking...' : 'Check payment status'}</Button>}
                      <div className="mt-5 flex flex-wrap gap-3">
                        <Button to="/dashboard/passenger/bookings">Go to My Bookings</Button>
                        <Button variant="outline" to="/dashboard/passenger/tickets">My Tickets</Button>
                        {currentPaymentStatus !== 'SUCCESS' && <Button variant="outline" onClick={() => { setPaymentResult(null); setOtpInfo(null); setOtpCode(''); }}>Change payment method</Button>}
                      </div>
                    </div>
                  )}
                  <div className="mt-6 rounded-xl border border-primary-100 p-4">
                    <h3 className="text-sm font-bold text-primary-900">Tickets in this booking</h3>
                    <div className="mt-3 space-y-2">
                      {(bookingResult.tickets || []).map((t) => (
                        <div key={t.id} className="flex items-center justify-between text-sm">
                          <span className="text-primary-700">{t.passengerName} - Seat {t.seatNumber}</span>
                          <span className="font-mono text-xs text-primary-500">{t.ticketNumber}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <aside className="space-y-4">
              <div className="sm-book-trip__aside-card">
                <div className="sm-book-trip__aside-photo"><img src={BUS_IMAGES.terminal.src} alt={BUS_IMAGES.terminal.alt} loading="lazy" decoding="async" /></div>
                <div className="sm-book-trip__aside-body">
                  <h3 className="font-display text-base font-bold text-primary-900">Trip summary</h3>
                  <dl className="mt-4 space-y-3 text-sm">
                    <div className="flex gap-3"><MapPin className="mt-0.5 h-4 w-4 text-[#ff6a00]" /><div><dt className="text-primary-400">Route</dt><dd className="font-semibold text-primary-900">{schedule.route.origin} → {schedule.route.destination}</dd></div></div>
                    <div className="flex gap-3"><CalendarDays className="mt-0.5 h-4 w-4 text-[#ff6a00]" /><div><dt className="text-primary-400">Departure</dt><dd className="font-semibold text-primary-900">{formatDateTime(schedule.departureTime)}</dd></div></div>
                    <div className="flex gap-3"><Clock className="mt-0.5 h-4 w-4 text-[#ff6a00]" /><div><dt className="text-primary-400">Arrival</dt><dd className="font-semibold text-primary-900">{formatDateTime(schedule.arrivalTime)}</dd></div></div>
                    <div className="flex gap-3"><Bus className="mt-0.5 h-4 w-4 text-[#ff6a00]" /><div><dt className="text-primary-400">Bus</dt><dd className="font-semibold text-primary-900">{schedule.bus.plateNumber} {schedule.bus.model ? `(${schedule.bus.model})` : ''}</dd></div></div>
                    <div className="flex gap-3"><Ticket className="mt-0.5 h-4 w-4 text-[#ff6a00]" /><div><dt className="text-primary-400">Fare</dt><dd className="font-semibold text-primary-900">{formatCurrency(schedule.basePrice)}{schedule.vipPrice !== schedule.basePrice ? ` / VIP ${formatCurrency(schedule.vipPrice)}` : ''}</dd></div></div>
                  </dl>
                  <div className="mt-5 border-t border-primary-100 pt-4">
                    <div className="flex items-center justify-between text-sm"><span className="text-primary-500">Selected seats</span><span className="font-semibold text-primary-900">{selectedSeatIds.length}</span></div>
                    <div className="mt-2 flex items-center justify-between"><span className="text-sm text-primary-500">Total</span><span className="font-display text-xl font-extrabold text-primary-900">{formatCurrency(total)}</span></div>
                  </div>
                </div>
              </div>
              <div className="sm-book-trip__trust">
                <p className="font-semibold text-white flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[#ffb87a]" /> Booking safety</p>
                <p className="mt-2 text-xs leading-5">Seat availability is checked on the server. If someone else books a seat first, you will be asked to choose another seat.</p>
              </div>
            </aside>
          </div>
        )}
      </Container>
    </div>
  );
}
