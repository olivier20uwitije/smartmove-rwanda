import { Armchair, Bus, CalendarDays, Clock, Info, MapPin, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import Badge from '../common/Badge';
import Button from '../common/Button';
import Modal from '../common/Modal';
import { formatCurrency, formatDate, formatDuration } from '../../utils/format';
import useAuth from '../../hooks/useAuth';

function DetailItem({ icon: Icon, label, value }) {
  return (
    <div className="rounded-xl bg-surface-muted p-3">
      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-primary-400">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </div>
      <p className="mt-1.5 text-sm font-semibold text-primary-900">{value}</p>
    </div>
  );
}

export default function TripDetailsModal({ trip, open, onClose }) {
  const { isAuthenticated } = useAuth();
  if (!trip) return null;

  const hasRating = Number.isFinite(trip.rating) && trip.rating > 0;
  const amenities = trip.amenities || [];
  const scheduleId = trip.scheduleId || trip.id;
  const canBook = !trip.isSample && scheduleId && trip.seatsAvailable > 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={trip.operator}
      description={`${trip.from} to ${trip.to} · ${formatDate(trip.date)}`}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-5 text-primary-500">
            {canBook ? 'Select seats, enter passenger details, and confirm your booking.' : 'This trip is not bookable right now.'}
          </p>
          <div className="flex gap-2 sm:w-auto">
            <Button variant="outline" onClick={onClose}>Close</Button>
            {canBook && (
              <Button
                to={isAuthenticated ? `/book/${scheduleId}` : `/login?next=/book/${scheduleId}`}
                onClick={onClose}
              >
                {isAuthenticated ? 'Book this trip' : 'Sign in to book'}
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        {trip.isSample && <Badge variant="sample">Sample trip data</Badge>}
        <Badge variant="neutral">
          <Bus className="h-3 w-3" aria-hidden="true" />
          {trip.busType}
        </Badge>
        {hasRating && (
          <Badge variant="info">
            <Star className="h-3 w-3 fill-current" aria-hidden="true" />
            {trip.rating.toFixed(1)} rating
          </Badge>
        )}
      </div>

      <div className="mt-4 flex items-center gap-3 rounded-2xl bg-primary-900 p-4 text-white">
        <div className="text-center">
          <p className="font-display text-2xl font-extrabold">{trip.departureTime}</p>
          <p className="mt-0.5 text-xs font-medium text-primary-300">{trip.from}</p>
        </div>
        <div className="flex flex-1 flex-col items-center">
          <span className="text-[11px] font-semibold text-secondary-300">
            {formatDuration(trip.durationMinutes)}
          </span>
          <span className="mt-1 h-px w-full bg-white/20" />
          <span className="mt-1 text-[11px] text-primary-300">{trip.distanceKm} km</span>
        </div>
        <div className="text-center">
          <p className="font-display text-2xl font-extrabold">{trip.arrivalTime}</p>
          <p className="mt-0.5 text-xs font-medium text-primary-300">{trip.to}</p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <DetailItem icon={CalendarDays} label="Travel date" value={formatDate(trip.date)} />
        <DetailItem icon={Clock} label="Duration" value={formatDuration(trip.durationMinutes)} />
        <DetailItem icon={MapPin} label="Distance" value={`${trip.distanceKm} km`} />
        <DetailItem
          icon={Armchair}
          label="Seats available"
          value={`${trip.seatsAvailable} seats`}
        />
      </div>

      <div className="mt-4 flex items-center justify-between rounded-2xl border border-primary-100 p-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary-400">Fare per seat</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-primary-900">
            {formatCurrency(trip.fare)}
          </p>
        </div>
        <Badge variant={trip.seatsAvailable <= 10 ? 'accent' : 'success'}>
          {trip.seatsAvailable <= 10 ? 'Limited seats' : 'Seats available'}
        </Badge>
      </div>

      {amenities.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-bold uppercase tracking-wide text-primary-400">On board</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {amenities.map((amenity) => (
              <span
                key={amenity}
                className="rounded-lg bg-primary-50 px-2.5 py-1 text-xs font-medium text-primary-600"
              >
                {amenity}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="mt-4 flex items-start gap-2 rounded-xl bg-secondary-50 p-3 text-xs leading-5 text-secondary-800 ring-1 ring-inset ring-secondary-100">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>
          {trip.isSample
            ? 'This schedule is sample data because the backend does not expose trip endpoints yet.'
            : 'Schedule information comes from the SmartMove API. Seat reservation is confirmed on the server during booking.'}
        </p>
      </div>
    </Modal>
  );
}
