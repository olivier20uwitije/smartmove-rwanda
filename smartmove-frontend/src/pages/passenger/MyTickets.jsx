import { useEffect, useState } from 'react';
import { Ticket, QrCode, Calendar, MapPin, Bus, CheckCircle2, Clock, XCircle } from 'lucide-react';
import * as ticketService from '../../services/ticket.service';
import { formatCurrency, formatDateTime } from '../../utils/format';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ErrorMessage from '../../components/common/ErrorMessage';
import TicketQRCode from '../../components/tickets/TicketQRCode';
import StatusBadge from '../../components/dashboard/StatusBadge';
import '../../styles/pages/my-tickets.css';

function statusTone(status) {
  if (status === 'BOARDED') return 'bg-emerald-50 text-emerald-700 ring-emerald-200';
  if (status === 'READY_FOR_BOARDING' || status === 'CONFIRMED') return 'bg-blue-50 text-blue-700 ring-blue-200';
  if (status === 'CANCELLED' || status === 'EXPIRED') return 'bg-rose-50 text-rose-700 ring-rose-200';
  return 'bg-amber-50 text-amber-700 ring-amber-200';
}

export default function MyTickets() {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const data = await ticketService.getMyTickets();
      const list = Array.isArray(data) ? data : [];
      setTickets(list);
      setSelected((current) => {
        if (current && list.some((t) => t.id === current.id)) return list.find((t) => t.id === current.id) || current;
        return list[0] || null;
      });
    } catch (e) {
      setTickets([]);
      setSelected(null);
      setError(e?.message || 'Could not load tickets.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const safeTickets = Array.isArray(tickets) ? tickets : [];
  const upcoming = safeTickets.filter((t) => ['CONFIRMED', 'READY_FOR_BOARDING', 'PENDING'].includes(t?.status));
  const past = safeTickets.filter((t) => ['BOARDED', 'EXPIRED'].includes(t?.status));
  const cancelled = safeTickets.filter((t) => t?.status === 'CANCELLED');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary-900">My tickets</h1>
        <p className="mt-1 text-sm text-primary-500">Your digital tickets, QR codes, seat numbers and boarding status.</p>
      </div>

      {error && <ErrorMessage message={error} onRetry={load} />}
      {loading ? <LoadingSpinner label="Loading tickets..." /> : (
        <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-4">
            {[{ title: 'Upcoming / active', items: upcoming }, { title: 'Past trips', items: past }, { title: 'Cancelled', items: cancelled }].map((group) => (
              <section key={group.title} className="rounded-2xl border border-primary-100 bg-white p-4 shadow-card">
                <h2 className="font-display text-base font-bold text-primary-900">{group.title} <span className="text-primary-400">({group.items.length})</span></h2>
                {group.items.length === 0 ? <p className="mt-3 text-sm text-primary-500">No tickets in this section.</p> : (
                  <div className="mt-3 space-y-3">
                    {group.items.map((t) => (
                      <button key={t.id} type="button" onClick={() => setSelected(t)} className={`w-full rounded-xl border p-4 text-left transition ${selected?.id===t.id ? 'border-secondary-400 bg-secondary-50/40' : 'border-primary-100 hover:border-primary-200'}`}>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold text-primary-900">{t.origin} → {t.destination}</p>
                            <p className="mt-1 text-xs text-primary-500">{formatDateTime(t.departureTime)} • {t.companyName}</p>
                            <p className="mt-1 text-xs text-primary-500">Ticket {t.ticketNumber} • Seat {t.seatNumber} • {t.bookingRef}</p>
                          </div>
                          <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset ${statusTone(t.status)}`}>{t.status.replaceAll('_',' ')}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>

          <section className="rounded-2xl border border-primary-100 bg-white p-5 shadow-card">
            {!selected ? (
              <div className="flex min-h-72 flex-col items-center justify-center text-center text-primary-500">
                <QrCode className="h-10 w-10 text-primary-300" />
                <p className="mt-3 text-sm">Select a ticket to view its QR code.</p>
              </div>
            ) : (
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-secondary-600">Digital ticket</p>
                    <h2 className="mt-1 font-display text-xl font-extrabold text-primary-900">{selected.origin} → {selected.destination}</h2>
                    <p className="mt-1 text-sm text-primary-500">{selected.companyName}</p>
                  </div>
                  <StatusBadge status={selected.bookingStatus === 'CONFIRMED' ? 'CONFIRMED' : selected.bookingStatus} />
                </div>

                <div className="mt-5 flex flex-col items-center rounded-2xl bg-surface-muted p-5">
                  <TicketQRCode value={selected.qrValue} size={190} />
                  <p className="mt-3 text-xs font-semibold text-primary-700">{selected.ticketNumber}</p>
                  <p className="mt-1 text-[11px] text-primary-500">Show this QR code to authorized staff before boarding.</p>
                </div>

                <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
                  {[['Passenger', selected.passengerName], ['Seat', `${selected.seatNumber} (${selected.seatType})`], ['Departure', formatDateTime(selected.departureTime)], ['Arrival', formatDateTime(selected.arrivalTime)], ['Bus', selected.busPlate || selected.busModel || 'Assigned bus'], ['Fare', formatCurrency(selected.fare)], ['Booking ref', selected.bookingRef], ['Payment', selected.paymentStatus]].map(([k,v]) => (
                    <div key={k} className="rounded-xl bg-white border border-primary-100 p-3">
                      <dt className="text-[11px] font-bold uppercase tracking-wide text-primary-400">{k}</dt>
                      <dd className="mt-1 font-semibold text-primary-900">{v || '—'}</dd>
                    </div>
                  ))}
                </dl>

                <div className="mt-4 rounded-xl border border-primary-100 p-3 text-xs text-primary-600">
                  <p><span className="font-semibold">Boarding status:</span> {selected.status.replaceAll('_',' ')}{selected.checkedInAt ? ` (${formatDateTime(selected.checkedInAt)})` : ''}</p>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
