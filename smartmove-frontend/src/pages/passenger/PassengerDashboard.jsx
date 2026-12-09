import { useEffect, useState } from 'react';
import { getMyTickets } from '../../services/ticket.service';
import { fetchTrips } from '../../services/tripService';
import { formatCurrency, formatDateTime } from '../../utils/format';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ErrorMessage from '../../components/common/ErrorMessage';
import TicketQRCode from '../../components/tickets/TicketQRCode';
import StatusBadge from '../../components/dashboard/StatusBadge';
import TripCard from '../../components/trips/TripCard';
import '../../styles/pages/passenger-dashboard.css';

export default function PassengerDashboard() {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [availableTrips, setAvailableTrips] = useState([]);
  const [tripsLoading, setTripsLoading] = useState(true);
  const [tripsNotice, setTripsNotice] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const data = await getMyTickets();
      setTickets(Array.isArray(data) ? data : []);
    } catch (e) {
      setTickets([]);
      setError(e?.message || 'Failed to load tickets');
    } finally {
      setLoading(false);
    }
  }

  async function loadAvailableTrips() {
    setTripsLoading(true);
    try {
      const result = await fetchTrips({ passengers: 1, days: 60 });
      const bookable = (result.trips || []).filter((trip) => Number(trip.seatsAvailable) > 0);
      setAvailableTrips(bookable.slice(0, 6));
      setTripsNotice(result.notice || '');
    } catch (e) {
      setAvailableTrips([]);
      setTripsNotice(e?.message || '');
    } finally {
      setTripsLoading(false);
    }
  }

  useEffect(() => {
    load();
    loadAvailableTrips();
  }, []);

  const safeTickets = Array.isArray(tickets) ? tickets : [];
  const next = safeTickets.find((t) => ['CONFIRMED', 'READY_FOR_BOARDING', 'PENDING'].includes(t?.status));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary-900">Passenger dashboard</h1>
        <p className="mt-1 text-sm text-primary-500">Your upcoming trip, ticket access, and booking status.</p>
      </div>
      {error && <ErrorMessage message={error} onRetry={load} />}
      {loading ? <LoadingSpinner label="Loading your dashboard..." /> : (
        <div className="grid gap-5 lg:grid-cols-[1fr_0.9fr]">
          <section className="rounded-2xl border border-primary-100 bg-white p-5 shadow-card">
            <h2 className="font-display text-base font-bold text-primary-900">Next ticket</h2>
            {!next ? <p className="mt-3 text-sm text-primary-500">No upcoming ticket yet. Search trips to book.</p> : (
              <div className="mt-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-lg font-bold text-primary-900">{next.origin} to {next.destination}</p>
                    <p className="mt-1 text-sm text-primary-500">{formatDateTime(next.departureTime)}</p>
                    <p className="mt-1 text-sm text-primary-500">{next.companyName} | Seat {next.seatNumber} | {next.ticketNumber}</p>
                  </div>
                  <StatusBadge status={next.status === 'READY_FOR_BOARDING' ? 'CONFIRMED' : next.status} />
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl bg-surface-muted p-3"><p className="text-[11px] font-bold uppercase tracking-wide text-primary-400">Fare</p><p className="mt-1 font-semibold">{formatCurrency(next.fare)}</p></div>
                  <div className="rounded-xl bg-surface-muted p-3"><p className="text-[11px] font-bold uppercase tracking-wide text-primary-400">Payment</p><p className="mt-1 font-semibold">{next.paymentStatus}</p></div>
                </div>
              </div>
            )}
          </section>
          <section className="rounded-2xl border border-primary-100 bg-white p-5 shadow-card">
            <h2 className="font-display text-base font-bold text-primary-900">Quick QR</h2>
            {next?.qrValue ? <div className="mt-4 flex flex-col items-center"><TicketQRCode value={next.qrValue} size={180} /><p className="mt-3 text-xs text-primary-500">Present this code before boarding.</p></div> : <p className="mt-3 text-sm text-primary-500">Your QR code will appear after booking.</p>}
          </section>
        </div>
      )}

      <section className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-primary-900">Available trips</h2>
            <p className="mt-1 text-sm text-primary-500">Published departures you can book right now.</p>
          </div>
        </div>
        {tripsLoading ? <LoadingSpinner label="Loading available trips..." /> : availableTrips.length === 0 ? (
          <div className="rounded-2xl border border-primary-100 bg-white p-6 text-sm text-primary-500 shadow-card">
            No published trips are open for booking right now. {tripsNotice || 'Search trips to check more dates and routes.'}
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {availableTrips.map((trip) => (
              <TripCard key={trip.scheduleId ?? trip.id} trip={trip} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
