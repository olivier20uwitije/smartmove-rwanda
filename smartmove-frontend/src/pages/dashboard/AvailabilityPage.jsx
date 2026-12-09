import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import * as availabilityService from '../../services/availability.service';
import { formatCurrency, formatDateTime } from '../../utils/format';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import ErrorMessage from '../../components/common/ErrorMessage';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import StatsCard from '../../components/dashboard/StatsCard';
import DataTable from '../../components/dashboard/DataTable';
import StatusBadge from '../../components/dashboard/StatusBadge';
import '../../styles/pages/availability-page.css';

const PAGE_SIZE = 10;

function occupancyTone(occupancy) {
  if (occupancy >= 80) return 'bg-rose-500';
  if (occupancy >= 50) return 'bg-amber-500';
  return 'bg-emerald-500';
}

export default function AvailabilityPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({
    origin: '',
    destination: '',
    date: '',
    days: '21',
  });
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = requestId.current + 1;
    requestId.current = id;
    setLoading(true);
    setError('');
    try {
      const result = await availabilityService.listTrips({
        days: filters.days,
        ...(filters.origin ? { origin: filters.origin } : {}),
        ...(filters.destination ? { destination: filters.destination } : {}),
        ...(filters.date ? { date: filters.date } : {}),
      });
      if (requestId.current !== id) return;
      setData(result);
      setPage(1);
    } catch (requestError) {
      if (requestId.current !== id) return;
      setData(null);
      setError(requestError.message);
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  const trips = Array.isArray(data?.trips) ? data.trips : [];
  const query = search.trim().toLowerCase();
  const filtered = query
    ? trips.filter((trip) =>
        [trip.route, trip.company, trip.bus, trip.status].join(' ').toLowerCase().includes(query),
      )
    : trips;
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const summary = data?.summary;
  const stats = summary
    ? [
        {
          label: 'Upcoming trips',
          value: summary.totalTrips,
          icon: 'BusFront',
          tone: 'blue',
          hint: `${filters.days}-day availability window`,
        },
        {
          label: 'Seats available',
          value: summary.seatsAvailable,
          icon: 'Gauge',
          tone: 'emerald',
          hint: `${summary.totalSeats} total seats`,
        },
        {
          label: 'Average occupancy',
          value: `${summary.averageOccupancy}%`,
          icon: 'Activity',
          tone: 'amber',
          hint: `${summary.highDemand} high-demand trips`,
        },
        {
          label: 'Sold out',
          value: summary.soldOut,
          icon: 'AlertCircle',
          tone: summary.soldOut > 0 ? 'rose' : 'slate',
          hint: `${summary.limited} departures nearly full`,
        },
      ]
    : [];

  const columns = [
    {
      key: 'route',
      label: 'Trip',
      render: (row) => (
        <div className="min-w-0">
          <p className="max-w-56 truncate font-semibold text-primary-900">{row.route}</p>
          <p className="mt-0.5 max-w-56 truncate text-xs text-primary-400">
            {row.company} Â· {row.driver}
          </p>
        </div>
      ),
    },
    {
      key: 'departureTime',
      label: 'Departure',
      render: (row) => (
        <div>
          <p className="font-medium text-primary-800">{formatDateTime(row.departureTime)}</p>
          <p className="text-xs text-primary-400">{row.durationMinutes} min journey</p>
        </div>
      ),
    },
    {
      key: 'bus',
      label: 'Bus',
      render: (row) => (
        <div>
          <p className="font-medium text-primary-800">{row.bus}</p>
          <p className="text-xs text-primary-400">{row.busModel}</p>
        </div>
      ),
    },
    {
      key: 'seatsAvailable',
      label: 'Seats',
      render: (row) => (
        <div>
          <p className="font-semibold text-primary-900">
            {row.seatsAvailable} <span className="text-xs font-normal text-primary-400">left</span>
          </p>
          <p className="text-xs text-primary-400">
            {row.capacity} capacity{row.heldSeats ? ` Â· ${row.heldSeats} held` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'occupancy',
      label: 'Occupancy',
      render: (row) => (
        <div className="w-28">
          <div className="flex items-center justify-between text-xs font-semibold text-primary-700">
            <span>{row.occupancy}%</span>
            <span className="font-medium text-primary-400">{row.demandLevel}</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-primary-100">
            <div
              className={`h-full rounded-full ${occupancyTone(row.occupancy)}`}
              style={{ width: `${Math.max(4, Math.min(100, row.occupancy))}%` }}
            />
          </div>
        </div>
      ),
    },
    {
      key: 'basePrice',
      label: 'Fare',
      render: (row) => (
        <div>
          <p className="font-semibold text-primary-900">{formatCurrency(row.basePrice)}</p>
          <p className="text-xs text-primary-400">VIP {formatCurrency(row.vipPrice)}</p>
        </div>
      ),
    },
    {
      key: 'availabilityStatus',
      label: 'Status',
      render: (row) => (
        <div>
          <StatusBadge status={row.availabilityStatus} />
          <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-primary-400">
            {row.status}
          </p>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary-900">
            Smart bus availability
          </h1>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-primary-500">
            Track seat capacity, held seats, occupancy and demand across upcoming departures before
            confirming a booking.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </div>

      {error && <ErrorMessage message={error} onRetry={load} />}

      <div className="flex flex-col gap-2 rounded-2xl border border-primary-100 bg-white p-3 shadow-card sm:flex-row sm:items-end sm:p-4">
        <label className="flex-1 text-xs font-bold uppercase tracking-wide text-primary-400">
          From
          <select
            value={filters.origin}
            onChange={(event) => setFilters((current) => ({ ...current, origin: event.target.value }))}
            className="mt-1.5 h-11 w-full rounded-xl border border-primary-200 bg-white px-3.5 text-sm font-medium normal-case tracking-normal text-primary-700 outline-none focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15"
          >
            <option value="">Any origin</option>
            {(data?.filters?.origins || []).map((origin) => (
              <option key={origin} value={origin}>
                {origin}
              </option>
            ))}
          </select>
        </label>
        <label className="flex-1 text-xs font-bold uppercase tracking-wide text-primary-400">
          To
          <select
            value={filters.destination}
            onChange={(event) =>
              setFilters((current) => ({ ...current, destination: event.target.value }))
            }
            className="mt-1.5 h-11 w-full rounded-xl border border-primary-200 bg-white px-3.5 text-sm font-medium normal-case tracking-normal text-primary-700 outline-none focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15"
          >
            <option value="">Any destination</option>
            {(data?.filters?.destinations || []).map((destination) => (
              <option key={destination} value={destination}>
                {destination}
              </option>
            ))}
          </select>
        </label>
        <label className="flex-1 text-xs font-bold uppercase tracking-wide text-primary-400">
          Travel date
          <Input
            type="date"
            value={filters.date}
            onChange={(event) => setFilters((current) => ({ ...current, date: event.target.value }))}
            className="mt-1.5"
          />
        </label>
        <label className="sm:w-36 text-xs font-bold uppercase tracking-wide text-primary-400">
          Window
          <select
            value={filters.days}
            onChange={(event) => setFilters((current) => ({ ...current, days: event.target.value }))}
            className="mt-1.5 h-11 w-full rounded-xl border border-primary-200 bg-white px-3.5 text-sm font-medium normal-case tracking-normal text-primary-700 outline-none focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15"
          >
            <option value="7">7 days</option>
            <option value="14">14 days</option>
            <option value="21">21 days</option>
            <option value="30">30 days</option>
            <option value="60">60 days</option>
          </select>
        </label>
      </div>

      {loading && !data ? (
        <div className="rounded-2xl border border-primary-100 bg-white shadow-card">
          <LoadingSpinner label="Loading live trip availability..." />
        </div>
      ) : data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat) => (
              <StatsCard key={stat.label} stat={stat} />
            ))}
          </div>

          <section className="overflow-hidden rounded-2xl border border-primary-100 bg-white shadow-card">
            <div className="flex flex-col gap-2 border-b border-primary-100 p-3 sm:flex-row sm:items-center sm:p-4">
              <div className="flex-1 sm:max-w-md">
                <Input
                  icon={Search}
                  placeholder="Search route, company or bus"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  aria-label="Search trips"
                />
              </div>
              <div className="flex items-center gap-2 sm:ml-auto">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setFilters({ origin: '', destination: '', date: '', days: '21' })}
                >
                  Clear filters
                </Button>
                <span className="text-xs font-medium text-primary-400">
                  {filtered.length} trip{filtered.length === 1 ? '' : 's'}
                </span>
              </div>
            </div>

            <DataTable
              columns={columns}
              rows={visible}
              loading={loading}
              emptyTitle="No trips match these filters"
              emptyMessage="Try another origin, destination or wider travel window."
            />

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-primary-100 px-4 py-3">
                <p className="text-xs text-primary-400">
                  Page {page} of {totalPages}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                    disabled={page <= 1}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
                    disabled={page >= totalPages}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
