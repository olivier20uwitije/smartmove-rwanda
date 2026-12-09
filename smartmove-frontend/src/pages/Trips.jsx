import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Info, SlidersHorizontal } from 'lucide-react';
import Container from '../components/common/Container';
import EmptyState from '../components/common/EmptyState';
import ErrorMessage from '../components/common/ErrorMessage';
import LoadingSpinner from '../components/common/LoadingSpinner';
import Badge from '../components/common/Badge';
import Button from '../components/common/Button';
import SearchForm from '../components/trips/SearchForm';
import TripCard from '../components/trips/TripCard';
import TripDetailsModal from '../components/trips/TripDetailsModal';
import { fetchTrips } from '../services/tripService';
import { formatDate, getTodayISO } from '../utils/format';
import { BUS_IMAGES } from '../utils/busImages';
import '../styles/pages/trips.css';

const SORT_OPTIONS = [
  { value: 'departure', label: 'Earliest departure' },
  { value: 'fare', label: 'Lowest fare' },
  { value: 'duration', label: 'Shortest journey' },
  { value: 'seats', label: 'Most seats available' },
];

export default function Trips() {
  const [searchParams, setSearchParams] = useSearchParams();
  const hasAnyParam = ['from', 'to', 'date', 'passengers'].some((key) => searchParams.has(key));
  const from = searchParams.get('from') ?? (hasAnyParam ? '' : 'Kigali');
  const to = searchParams.get('to') ?? (hasAnyParam ? '' : 'Huye');
  const date = searchParams.get('date') || getTodayISO();
  const passengers = Number(searchParams.get('passengers') || 1);

  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');
  const [sortBy, setSortBy] = useState('departure');
  const [selectedTrip, setSelectedTrip] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchTrips({ from, to, date, passengers })
      .then((result) => {
        if (!active) return;
        setTrips(result.trips);
        setNotice(result.notice);
      })
      .catch((requestError) => {
        if (!active) return;
        setTrips([]);
        setError(requestError.message);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [from, to, date, passengers, reloadKey]);

  const sortedTrips = useMemo(() => {
    const nextTrips = [...trips];
    switch (sortBy) {
      case 'fare': return nextTrips.sort((a, b) => a.fare - b.fare);
      case 'duration': return nextTrips.sort((a, b) => a.durationMinutes - b.durationMinutes);
      case 'seats': return nextTrips.sort((a, b) => b.seatsAvailable - a.seatsAvailable);
      default: return nextTrips.sort((a, b) => a.departureTime.localeCompare(b.departureTime));
    }
  }, [trips, sortBy]);

  function handleSearch(values) {
    setSearchParams({ from: values.from, to: values.to, date: values.date, passengers: String(values.passengers) });
  }
  function handleClear() { setSearchParams({}); setSortBy('departure'); }

  const routeLabel = from && to ? `${from} to ${to}` : to ? `trips to ${to}` : from ? `trips from ${from}` : 'all available trips';

  return (
    <div className="sm-trips">
      <section className="sm-trips-hero" aria-label="Trips search header">
        <div className="sm-trips-hero__bg" aria-hidden="true">
          <img src={BUS_IMAGES.highway.src} alt={BUS_IMAGES.highway.alt} loading="eager" fetchPriority="high" decoding="async" />
          <div className="sm-trips-hero__overlay" />
        </div>
        <Container>
          <div className="sm-trips-hero__inner">
            <span className="sm-trips-kicker">Plan your journey</span>
            <h1 className="sm-trips-title">Find bus trips across Rwanda</h1>
            <p className="sm-trips-lead">Compare operators, departure times, available seats and fares. Choose the trip that fits your day.</p>
          </div>
        </Container>
      </section>

      <section className="sm-trips-body">
        <Container>
          <div className="sm-trips-search">
            <div className="sm-home-search-card">
              <SearchForm initialValues={{ from, to, date, passengers }} onSubmit={handleSearch} />
            </div>
          </div>

          <div className="sm-trips-panel">
            <div className="sm-trips-toolbar">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="sm-trips-count">{loading ? 'Searching trips...' : `${sortedTrips.length} trips found`}</h2>
                  {notice && <Badge variant="sample">Live search</Badge>}
                </div>
                <p className="sm-trips-sub">{routeLabel} · {formatDate(date)} · {passengers} {passengers === 1 ? 'passenger' : 'passengers'}</p>
              </div>

              {!loading && !error && trips.length > 0 && (
                <div className="flex items-end gap-2">
                  <SlidersHorizontal className="mb-3 h-4 w-4 text-primary-400" aria-hidden="true" />
                  <label className="w-56">
                    <span className="mb-1.5 block text-xs font-semibold text-primary-500">Sort by</span>
                    <select value={sortBy} onChange={(event) => setSortBy(event.target.value)} className="h-10 w-full rounded-xl border border-primary-200 bg-white px-3 text-sm font-medium text-primary-900 shadow-sm outline-none transition focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15">
                      {SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                  </label>
                </div>
              )}
            </div>

            {notice && (
              <div className="sm-trips-notice">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>{notice}</p>
              </div>
            )}

            {loading && <LoadingSpinner label="Finding available trips..." />}
            {!loading && error && <ErrorMessage title="Could not load trips" message={error} onRetry={() => setReloadKey((key) => key + 1)} />}
            {!loading && !error && sortedTrips.length === 0 && (
              <EmptyState
                title="No trips match this search"
                description="We could not find available trips for this route, date and passenger count. Try a different route or date."
                action={<div className="flex flex-col gap-2 sm:flex-row"><Button to="/routes" variant="primary" size="sm">Browse routes</Button><Button variant="outline" size="sm" onClick={handleClear}>Clear search</Button></div>}
              />
            )}
            {!loading && !error && sortedTrips.length > 0 && (
              <div className="sm-trips-grid">
                {sortedTrips.map((trip) => <TripCard key={trip.id} trip={trip} onViewDetails={setSelectedTrip} />)}
              </div>
            )}

            <div className="sm-trips-side-note" aria-label="Travel comfort">
              <div className="sm-trips-side-note__media">
                <img src={BUS_IMAGES.terminal.src} alt={BUS_IMAGES.terminal.alt} loading="lazy" decoding="async" />
              </div>
              <div className="sm-trips-side-note__body">
                <h3 className="sm-trips-side-note__title">Travel with trusted operators</h3>
                <p className="sm-trips-side-note__text">SmartMove helps you compare real schedules, seat availability and fares before you book. Choose the right departure and travel with confidence.</p>
              </div>
            </div>
          </div>
        </Container>
      </section>

      <TripDetailsModal trip={selectedTrip} open={Boolean(selectedTrip)} onClose={() => setSelectedTrip(null)} />
    </div>
  );
}
