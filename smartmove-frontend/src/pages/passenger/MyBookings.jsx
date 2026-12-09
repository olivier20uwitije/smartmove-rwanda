import { useEffect, useState } from 'react';
import { getMyBookings, cancelBooking } from '../../services/booking.service';
import { initiatePayment } from '../../services/payment.service';
import { formatCurrency, formatDateTime } from '../../utils/format';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ErrorMessage from '../../components/common/ErrorMessage';
import Button from '../../components/common/Button';
import StatusBadge from '../../components/dashboard/StatusBadge';
import '../../styles/pages/my-bookings.css';

export default function MyBookings() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const data = await getMyBookings();
      setBookings(Array.isArray(data) ? data : []);
    } catch (e) {
      setBookings([]);
      setError(e?.message || 'Failed to load bookings');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  const safeBookings = Array.isArray(bookings) ? bookings : [];

  async function pay(bookingId, method='MOMO') {
    setBusy(`pay-${bookingId}`);
    try {
      const res = await initiatePayment({ bookingId, method });
      window.alert(res?.nextStep || 'Payment initiated. Booking will be confirmed after verified provider confirmation.');
      await load();
    } catch (e) { window.alert(e.message || 'Payment failed to start'); }
    finally { setBusy(''); }
  }

  async function cancel(id) {
    if (!window.confirm('Cancel this booking? Seats will be released.')) return;
    setBusy(`cancel-${id}`);
    try { await cancelBooking(id, { reason: 'Cancelled by passenger' }); await load(); }
    catch (e) { window.alert(e.message || 'Could not cancel booking'); }
    finally { setBusy(''); }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary-900">My bookings</h1>
        <p className="mt-1 text-sm text-primary-500">Track booking status, payments, and ticket readiness.</p>
      </div>
      {error && <ErrorMessage message={error} onRetry={load} />}
      {loading ? <LoadingSpinner label="Loading bookings..." /> : safeBookings.length === 0 ? (
        <div className="rounded-2xl border border-primary-100 bg-white p-8 text-center text-sm text-primary-500 shadow-card">No bookings yet. Search trips to book your first seat.</div>
      ) : (
        <div className="space-y-4">
          {safeBookings.map((b) => (
            <div key={b.id} className="rounded-2xl border border-primary-100 bg-white p-5 shadow-card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-display text-lg font-bold text-primary-900">{b.origin} → {b.destination}</p>
                  <p className="mt-1 text-sm text-primary-500">{formatDateTime(b.departureTime)} • {b.companyName} • {b.busPlate}</p>
                  <p className="mt-1 text-xs text-primary-500">Booking {b.bookingRef} • {b.tickets?.length || 0} ticket(s)</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={b.status} />
                  <StatusBadge status={b.paymentStatus || 'PENDING'} />
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2 text-xs text-primary-600">
                {(b.tickets||[]).map((t) => <span key={t.id} className="rounded-lg bg-surface-muted px-2.5 py-1">Seat {t.seatNumber} • {t.ticketNumber} • {t.status}</span>)}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-primary-100 pt-4">
                <p className="font-semibold text-primary-900">Total: {formatCurrency(b.totalAmount)}</p>
                <div className="flex flex-wrap gap-2">
                  {b.status === 'PENDING' && (
                    <>
                      <Button size="sm" variant="outline" disabled={busy===`pay-${b.id}`} onClick={() => pay(b.id,'MOMO')}>{busy===`pay-${b.id}`?'Processing...':'Pay with MoMo'}</Button>
                      <Button size="sm" variant="outline" disabled={busy===`pay-${b.id}`} onClick={() => pay(b.id,'CARD')}>Pay by card</Button>
                    </>
                  )}
                  {['PENDING','CONFIRMED'].includes(b.status) && (
                    <Button size="sm" variant="ghost" disabled={busy===`cancel-${b.id}`} onClick={() => cancel(b.id)}>{busy===`cancel-${b.id}`?'Cancelling...':'Cancel booking'}</Button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
