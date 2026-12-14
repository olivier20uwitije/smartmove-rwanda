import { useRef, useState } from 'react';
import { CheckCircle2, ScanLine, Search, TicketCheck, TriangleAlert, Camera } from 'lucide-react';
import * as dashboardService from '../../services/dashboard.service';
import * as ticketService from '../../services/ticket.service';
import { formatDateTime } from '../../utils/format';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import ErrorMessage from '../../components/common/ErrorMessage';
import Modal from '../../components/common/Modal';
import StatusBadge from '../../components/dashboard/StatusBadge';
import QrCameraScanner from '../../components/tickets/QrCameraScanner';
import '../../styles/pages/verify-ticket-page.css';

const RESULT_COPY = {
  ACCEPTED: 'VALID — BOARDING ALLOWED.',
  ALREADY_USED: 'ALREADY USED — TICKET HAS BEEN SCANNED.',
  CANCELLED: 'CANCELLED — BOARDING NOT ALLOWED.',
  INVALID: 'INVALID TICKET — TICKET NOT RECOGNIZED.',
  UNPAID: 'PAYMENT NOT CONFIRMED — VERIFY PAYMENT.',
  WRONG_TRIP: 'WRONG TRIP — TICKET BELONGS TO ANOTHER JOURNEY.',
  UNAUTHORIZED: 'INVALID TICKET — TICKET NOT RECOGNIZED.',
};

export default function VerifyTicketPage() {
  const inputRef = useRef(null);
  const [ticketNumber, setTicketNumber] = useState('');
  const [scheduleId, setScheduleId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  async function submitVerification(rawValue) {
    const value = String(rawValue ?? ticketNumber).trim();
    if (!value) {
      setError('Enter a ticket number or scanned QR value to verify.');
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);
    try {
      const isQr = value.includes('.') || value.length > 40;
      const response = await ticketService.scanTicket({
        ...(isQr ? { qrValue: value } : { ticketNumber: value }),
        ...(scheduleId.trim() ? { scheduleId: Number(scheduleId) } : {}),
      });
      setResult(response);
      setTicketNumber('');
      inputRef.current?.focus();
    } catch (requestError) {
      // fallback to existing dashboard action for compatibility
      try {
        const fallback = await dashboardService.performAction('tickets.verify', { ticketNumber: value });
        setResult({ ...fallback, ok: fallback.result === 'ACCEPTED', message: RESULT_COPY[fallback.result] || 'Ticket verification completed.' });
        setTicketNumber('');
      } catch {
        setError(requestError.message);
      }
    } finally {
      setLoading(false);
    }
  }

  function verify(event) {
    event.preventDefault();
    submitVerification();
  }

  function handleScan(value) {
    setScannerOpen(false);
    setTicketNumber(value);
    submitVerification(value);
  }

  const accepted = result?.result === 'ACCEPTED' || result?.ok === true;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary-900">
          Verify ticket
        </h1>
        <p className="mt-1 text-sm text-primary-500">
          Scan or enter a ticket number to validate boarding.
        </p>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.1fr_1fr]">
        <section className="rounded-2xl border border-primary-100 bg-white p-5 shadow-card">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-secondary-50 text-secondary-600">
              <ScanLine className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-primary-900">Ticket scanner</h2>
              <p className="text-xs text-primary-400">Manual entry, QR payload, or barcode value</p>
            </div>
          </div>

          <form onSubmit={verify} className="mt-5 space-y-4">
            {error && <ErrorMessage title="Verification failed" message={error} />}
            <Input
              ref={inputRef}
              label="Ticket number / QR value"
              icon={TicketCheck}
              placeholder="Scan QR or enter ticket number (e.g. SMT-...)"
              value={ticketNumber}
              onChange={(event) => setTicketNumber(event.target.value)}
              autoComplete="off"
              autoFocus
            />
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => setScannerOpen(true)}
            >
              <Camera className="h-4 w-4" />
              Scan QR with camera
            </Button>
            <Input
              label="Trip/schedule ID (optional)"
              icon={Search}
              placeholder="Only accept tickets for this trip"
              value={scheduleId}
              onChange={(event) => setScheduleId(event.target.value.replace(/[^0-9]/g, ''))}
              autoComplete="off"
            />
            <Button type="submit" disabled={loading} className="w-full">
              <Search className="h-4 w-4" />
              {loading ? 'Verifying...' : 'Verify ticket'}
            </Button>
            <p className="text-xs text-primary-500">Camera scanning uses your device camera and the same secure backend validation. If camera access is unavailable, enter the ticket number or QR payload manually.</p>
          </form>

          <div className="mt-5 rounded-xl bg-surface-muted p-4">
            <h3 className="text-xs font-bold uppercase tracking-wide text-primary-500">
              Verification checks
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs leading-5 text-primary-500">
              <li>Ticket must belong to your company.</li>
              <li>Booking must be confirmed and paid.</li>
              <li>Used, cancelled and refunded tickets are rejected.</li>
            </ul>
          </div>
        </section>

        <section className="rounded-2xl border border-primary-100 bg-white p-5 shadow-card">
          {!result ? (
            <div className="flex min-h-72 flex-col items-center justify-center text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50 text-primary-300">
                <TicketCheck className="h-7 w-7" />
              </span>
              <h2 className="mt-4 font-display text-base font-bold text-primary-900">
                Awaiting ticket
              </h2>
              <p className="mt-1 max-w-xs text-sm leading-6 text-primary-500">
                Verification results, passenger details and seat information will appear here.
              </p>
            </div>
          ) : (
            <div>
              <div
                className={`flex items-start gap-3 rounded-xl p-4 ${
                  accepted
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-rose-50 text-rose-800'
                }`}
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                    accepted ? 'bg-emerald-100' : 'bg-rose-100'
                  }`}
                >
                  {accepted ? (
                    <CheckCircle2 className="h-5 w-5" />
                  ) : (
                    <TriangleAlert className="h-5 w-5" />
                  )}
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-base font-bold">
                      {accepted ? 'Boarding approved' : 'Boarding rejected'}
                    </h2>
                    <StatusBadge status={result.result} />
                  </div>
                  <p className="mt-1 text-sm leading-6">
                    {result.message || RESULT_COPY[result.result] || 'Ticket verification completed.'}
                  </p>
                </div>
              </div>

              <dl className="mt-5 space-y-3">
                {[
                  ['Ticket', result.ticket?.ticketNumber],
                  ['Passenger', result.ticket?.passengerName],
                  ['Booked by', result.ticket?.passenger],
                  ['Booking', result.ticket?.bookingRef],
                  ['Route', result.ticket?.route],
                  ['Bus', result.ticket?.bus],
                  ['Seat', result.ticket?.seat],
                  ['Departure', formatDateTime(result.ticket?.departureTime)],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-start justify-between gap-4 border-b border-primary-50 pb-3">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-primary-400">
                      {label}
                    </dt>
                    <dd className="text-right text-sm font-semibold text-primary-900">{value || '—'}</dd>
                  </div>
                ))}
              </dl>

              <p className="mt-4 text-[11px] text-primary-400">
                Next passenger can be verified immediately.
              </p>
            </div>
          )}
        </section>
      </div>

      <Modal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        title="Scan ticket QR"
        description="Point your camera at the passenger's ticket QR code."
      >
        {scannerOpen && (
          <QrCameraScanner onScan={handleScan} onCancel={() => setScannerOpen(false)} />
        )}
      </Modal>
    </div>
  );
}
