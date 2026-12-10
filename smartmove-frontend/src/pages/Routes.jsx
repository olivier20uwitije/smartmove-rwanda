import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Info, MapPin, Route as RouteIcon, Search } from 'lucide-react';
import Badge from '../components/common/Badge';
import Button from '../components/common/Button';
import Container from '../components/common/Container';
import EmptyState from '../components/common/EmptyState';
import ErrorMessage from '../components/common/ErrorMessage';
import Input from '../components/common/Input';
import LoadingSpinner from '../components/common/LoadingSpinner';
import Select from '../components/common/Select';
import RouteCard from '../components/routes/RouteCard';
import { fetchRoutes } from '../services/routeService';
import { CITY_NAMES } from '../utils/constants';
import { BUS_IMAGES } from '../utils/busImages';
import '../styles/pages/routes.css';

const SORT_OPTIONS = [
  { value: 'duration', label: 'Shortest journey' },
  { value: 'distance', label: 'Shortest distance' },
  { value: 'fare', label: 'Lowest fare' },
];
const POPULAR_SEARCHES = [
  { from: 'Kigali', to: 'Huye' },
  { from: 'Kigali', to: 'Musanze' },
  { from: 'Kigali', to: 'Rubavu' },
  { from: 'Kigali', to: 'Nyagatare' },
];

export default function Routes() {
  const [searchParams, setSearchParams] = useSearchParams();
  const from = searchParams.get('from') || '';
  const to = searchParams.get('to') || '';
  const query = searchParams.get('q') || '';
  const [form, setForm] = useState({ from, to, query });
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');
  const [sortBy, setSortBy] = useState('duration');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => { setForm({ from, to, query }); }, [from, to, query]);
  useEffect(() => {
    let active = true;
    setLoading(true); setError(null);
    fetchRoutes({ from, to, query })
      .then((result) => { if (!active) return; setRoutes(result.routes); setNotice(result.notice); })
      .catch((requestError) => { if (!active) return; setRoutes([]); setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [from, to, query, reloadKey]);

  const sortedRoutes = useMemo(() => {
    const nextRoutes = [...routes];
    switch (sortBy) {
      case 'distance': return nextRoutes.sort((a, b) => a.distanceKm - b.distanceKm);
      case 'fare': return nextRoutes.sort((a, b) => a.fareMin - b.fareMin);
      default: return nextRoutes.sort((a, b) => a.durationMinutes - b.durationMinutes);
    }
  }, [routes, sortBy]);

  function applySearch(nextValues) {
    const params = {};
    if (nextValues.from) params.from = nextValues.from;
    if (nextValues.to) params.to = nextValues.to;
    if (nextValues.query) params.q = nextValues.query;
    setSearchParams(params);
  }
  function handleSubmit(event) { event.preventDefault(); applySearch(form); }
  function handlePopularSearch(pair) { const nextValues = { from: pair.from, to: pair.to, query: '' }; setForm(nextValues); applySearch(nextValues); }
  function handleClear() { const cleared = { from: '', to: '', query: '' }; setForm(cleared); setSearchParams({}); }
  const activeSearch = from || to || query ? [from, to].filter(Boolean).join(' to ') || 'matching routes' : 'all routes';

  return (
    <div className="sm-routes">
      <section className="sm-routes-hero">
        <div className="sm-routes-hero__bg" aria-hidden="true">
          <img src={BUS_IMAGES.road.src} alt={BUS_IMAGES.road.alt} loading="eager" fetchpriority="high" decoding="async" />
          <div className="sm-routes-hero__overlay" />
        </div>
        <Container>
          <div className="sm-routes-hero__inner">
            <span className="sm-routes-kicker">Route guide</span>
            <h1 className="sm-routes-title">Explore bus routes across Rwanda</h1>
            <p className="sm-routes-lead">See estimated journey times, distances, fare ranges and the operators serving each connection.</p>
          </div>
        </Container>
      </section>

      <section className="sm-routes-body">
        <Container>
          <div className="sm-routes-search">
            <div className="rounded-2xl bg-white p-4 shadow-lift ring-1 ring-primary-100 sm:p-5">
              <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
                <div className="lg:col-span-3"><Select label="From" placeholder="Any departure" options={CITY_NAMES} value={form.from} onChange={(event) => setForm((current) => ({ ...current, from: event.target.value }))} /></div>
                <div className="lg:col-span-3"><Select label="To" placeholder="Any destination" options={CITY_NAMES} value={form.to} onChange={(event) => setForm((current) => ({ ...current, to: event.target.value }))} /></div>
                <div className="lg:col-span-4"><Input label="Search routes" icon={Search} placeholder="City, operator or keyword" value={form.query} onChange={(event) => setForm((current) => ({ ...current, query: event.target.value }))} /></div>
                <div className="lg:col-span-2"><Button type="submit" variant="primary" className="w-full"><Search className="h-4 w-4" aria-hidden="true" />Search</Button></div>
              </form>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-primary-100 pt-4">
                <span className="text-[11px] font-bold uppercase tracking-wide text-primary-400">Popular</span>
                {POPULAR_SEARCHES.map((pair) => (
                  <button key={`${pair.from}-${pair.to}`} type="button" onClick={() => handlePopularSearch(pair)} className="rounded-full bg-surface-muted px-3 py-1.5 text-xs font-semibold text-primary-600 transition hover:bg-secondary-50 hover:text-secondary-700">{pair.from} → {pair.to}</button>
                ))}
              </div>
            </div>
          </div>

          <div className="sm-routes-panel">
            <div className="sm-routes-toolbar">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="sm-routes-count">{loading ? 'Loading routes...' : `${sortedRoutes.length} routes found`}</h2>
                  {notice && <Badge variant="sample">Live data</Badge>}
                </div>
                <p className="sm-routes-sub">Showing {activeSearch}{query ? ` matching “${query}”` : ''}</p>
              </div>
              {!loading && !error && routes.length > 0 && (
                <label className="w-56">
                  <span className="mb-1.5 block text-xs font-semibold text-primary-500">Sort by</span>
                  <select value={sortBy} onChange={(event) => setSortBy(event.target.value)} className="h-10 w-full rounded-xl border border-primary-200 bg-white px-3 text-sm font-medium text-primary-900 shadow-sm outline-none transition focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15">
                    {SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </label>
              )}
            </div>

            {notice && <div className="sm-routes-notice"><Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><p>{notice}</p></div>}
            {loading && <LoadingSpinner label="Loading route information..." />}
            {!loading && error && <ErrorMessage title="Could not load routes" message={error} onRetry={() => setReloadKey((key) => key + 1)} />}
            {!loading && !error && sortedRoutes.length === 0 && (
              <EmptyState icon={RouteIcon} title="No routes match your search" description="Try another departure or destination, or clear the filters to see every route." action={<Button variant="outline" size="sm" onClick={handleClear}>Clear filters</Button>} />
            )}
            {!loading && !error && sortedRoutes.length > 0 && <div className="sm-routes-grid">{sortedRoutes.map((route) => <RouteCard key={route.id} route={route} />)}</div>}

            <div className="sm-routes-feature">
              <div className="sm-routes-feature__media"><img src={BUS_IMAGES.intercity.src} alt={BUS_IMAGES.intercity.alt} loading="lazy" decoding="async" /></div>
              <div className="sm-routes-feature__body">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#fff3eb] text-[#ff6a00] mb-3"><MapPin className="h-5 w-5" /></span>
                <h2 className="sm-routes-feature__title">Not sure which route to take?</h2>
                <p className="sm-routes-feature__text">Search trips by date and passenger count to see available schedules for any route. SmartMove helps you compare options before you travel.</p>
                <div className="mt-4"><Button to="/trips" variant="primary" size="sm">Find a trip</Button></div>
              </div>
            </div>
          </div>
        </Container>
      </section>
    </div>
  );
}
