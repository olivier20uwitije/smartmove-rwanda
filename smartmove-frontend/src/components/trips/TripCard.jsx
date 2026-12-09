import { ArrowRight, Armchair, Bus, Clock, Star, Ticket } from 'lucide-react';
import Badge from '../common/Badge';
import Button from '../common/Button';
import useAuth from '../../hooks/useAuth';
import { formatCurrency, formatDate, formatDuration } from '../../utils/format';
import { BUS_IMAGE_LIST } from '../../utils/busImages';

const BOOKABLE_STATUSES = ['SCHEDULED', 'BOARDING'];

export default function TripCard({ trip, onViewDetails }) {
  const { isAuthenticated } = useAuth();
  const seatsVariant = trip.seatsAvailable <= 10 ? 'accent' : 'success';
  const hasRating = Number.isFinite(trip.rating) && trip.rating > 0;
  const amenities = trip.amenities || [];
  const scheduleId = trip.scheduleId ?? trip.id ?? null;
  const statusBookable = !trip.status || BOOKABLE_STATUSES.includes(trip.status);
  const canBook = Boolean(scheduleId) && !trip.isSample && statusBookable && Number(trip.seatsAvailable) > 0;
  const bookTarget = isAuthenticated ? `/book/${scheduleId}` : `/login?next=${encodeURIComponent(`/book/${scheduleId}`)}`;
  const imageIndex = Math.abs(String(trip.id || trip.scheduleId || trip.from || '0').split('').reduce((a,c)=>a+c.charCodeAt(0),0)) % BUS_IMAGE_LIST.length;
  const image = BUS_IMAGE_LIST[imageIndex];

  return (
    <article className="group overflow-hidden rounded-2xl border border-primary-100 bg-white shadow-card transition duration-200 hover:-translate-y-0.5 hover:border-[#ffd6b8] hover:shadow-lift">
      <div className="grid sm:grid-cols-[180px_1fr]">
        <div className="relative min-h-[160px] bg-slate-200">
          <img src={image.src} alt={image.alt} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#172337]/35 via-transparent to-transparent" />
          {trip.isSample && <div className="absolute left-3 top-3"><Badge variant="sample">Sample</Badge></div>}
        </div>
        <div className="p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#fff3eb] text-[#ff6a00]">
                <Bus className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-primary-900">{trip.operator}</h3>
                </div>
                <p className="mt-0.5 text-xs text-primary-500">{trip.busType}</p>
              </div>
            </div>
            {hasRating && (
              <div className="flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 ring-1 ring-inset ring-amber-100">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                {trip.rating.toFixed(1)}
              </div>
            )}
          </div>

          <div className="mt-5 flex items-stretch gap-3 sm:gap-4">
            <div className="min-w-[72px]">
              <p className="font-display text-xl font-extrabold text-primary-900">{trip.departureTime}</p>
              <p className="mt-0.5 text-xs font-semibold text-primary-500">{trip.from}</p>
            </div>
            <div className="flex flex-1 flex-col items-center justify-center gap-1.5">
              <span className="flex items-center gap-1 text-[11px] font-semibold text-primary-400">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {formatDuration(trip.durationMinutes)}
              </span>
              <div className="flex w-full items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-primary-300" />
                <span className="h-px flex-1 bg-gradient-to-r from-primary-200 via-[#ffb87a] to-primary-200" />
                <ArrowRight className="h-3.5 w-3.5 text-[#ff6a00]" aria-hidden="true" />
              </div>
              <span className="text-[11px] text-primary-400">{formatDate(trip.date, { weekday: 'short', year: undefined })}</span>
            </div>
            <div className="min-w-[72px] text-right">
              <p className="font-display text-xl font-extrabold text-primary-900">{trip.arrivalTime}</p>
              <p className="mt-0.5 text-xs font-semibold text-primary-500">{trip.to}</p>
            </div>
          </div>

          {amenities.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-1.5">
              {amenities.map((amenity) => (
                <span key={amenity} className="rounded-lg bg-surface-muted px-2 py-1 text-[11px] font-medium text-primary-500">{amenity}</span>
              ))}
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-primary-100 pt-4">
            <div className="flex items-center gap-3">
              <Badge variant={seatsVariant}><Armchair className="h-3 w-3" aria-hidden="true" />{trip.seatsAvailable} seats left</Badge>
              <span className="text-xs text-primary-400">{trip.distanceKm} km</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <div className="text-right">
                <p className="text-[11px] font-medium uppercase tracking-wide text-primary-400">Fare</p>
                <p className="font-display text-lg font-extrabold text-primary-900">{formatCurrency(trip.fare)}</p>
              </div>
              {canBook && (
                <Button variant="primary" size="sm" to={bookTarget} aria-label={`Book Now for ${trip.from} to ${trip.to}`}>
                  <Ticket className="h-3.5 w-3.5" aria-hidden="true" /> Book Now
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => onViewDetails?.(trip)}>
                View Details <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
