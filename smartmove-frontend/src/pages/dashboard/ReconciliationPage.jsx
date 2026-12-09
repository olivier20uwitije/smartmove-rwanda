import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, RefreshCw, Scale, Search, ShieldCheck } from 'lucide-react';
import * as reconciliationService from '../../services/reconciliation.service';
import { formatCurrency, formatDateTime, humanise } from '../../utils/format';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import ErrorMessage from '../../components/common/ErrorMessage';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import StatsCard from '../../components/dashboard/StatsCard';
import DataTable from '../../components/dashboard/DataTable';
import StatusBadge from '../../components/dashboard/StatusBadge';
import '../../styles/pages/reconciliation-page.css';

const SEVERITY_TONES = {
  HIGH: 'bg-rose-50 text-rose-700 ring-rose-100',
  MEDIUM: 'bg-amber-50 text-amber-700 ring-amber-100',
  LOW: 'bg-primary-50 text-primary-600 ring-primary-100',
};

function SeverityBadge({ severity }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ring-1 ring-inset ${
        SEVERITY_TONES[severity] || SEVERITY_TONES.LOW
      }`}
    >
      {severity}
    </span>
  );
}

export default function ReconciliationPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [severity, setSeverity] = useState('');
  const [type, setType] = useState('');
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = requestId.current + 1;
    requestId.current = id;
    setLoading(true);
    setError('');
    try {
      const result = await reconciliationService.getReconciliation();
      if (requestId.current !== id) return;
      setData(result);
    } catch (requestError) {
      if (requestId.current !== id) return;
      setData(null);
      setError(requestError.message);
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function run() {
    setRunning(true);
    setError('');
    setNotice('');
    try {
      const result = await reconciliationService.runReconciliation();
      setData(result);
      setNotice(
        `Reconciliation completed. ${result.summary.exceptionCount} exception${
          result.summary.exceptionCount === 1 ? '' : 's'
        } found.`,
      );
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setRunning(false);
    }
  }

  const summary = data?.summary;
  const stats = summary
    ? [
        {
          label: 'Successful payments',
          value: formatCurrency(summary.successfulAmount),
          icon: 'CreditCard',
          tone: 'blue',
          hint: `${summary.successfulCount || 0} captured transaction${
            (summary.successfulCount || 0) === 1 ? '' : 's'
          }`,
        },
        {
          label: 'Match rate',
          value: `${summary.matchRate ?? 0}%`,
          icon: 'ShieldCheck',
          tone: (summary.matchRate ?? 0) >= 95 ? 'emerald' : 'amber',
          hint: `${summary.reconciledCount || 0} payments fully matched`,
        },
        {
          label: 'Exceptions',
          value: summary.exceptionCount || 0,
          icon: 'AlertCircle',
          tone: (summary.exceptionCount || 0) > 0 ? 'rose' : 'emerald',
          hint: `${summary.highSeverity || 0} high severity`,
        },
        {
          label: 'Unmatched amount',
          value: formatCurrency(summary.unmatchedAmount),
          icon: 'Scale',
          tone: 'violet',
          hint: `${summary.pendingCount || 0} pending Aï¿½ ${summary.refundedCount || 0} refunded`,
        },
      ]
    : [];

  const exceptions = Array.isArray(data?.exceptions) ? data.exceptions : [];
  const query = search.trim().toLowerCase();
  const filtered = exceptions.filter((exception) => {
    if (severity && exception.severity !== severity) return false;
    if (type && exception.type !== type) return false;
    if (query) {
      const haystack = [
        exception.transactionRef,
        exception.bookingRef,
        exception.route,
        exception.company,
        exception.title,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  const columns = [
    {
      key: 'title',
      label: 'Exception',
      render: (row) => (
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <SeverityBadge severity={row.severity} />
            <span className="text-[10px] font-bold uppercase tracking-wide text-primary-400">
              {humanise(row.type)}
            </span>
          </div>
          <p className="mt-1 max-w-64 text-sm font-semibold text-primary-900">{row.title}</p>
          <p className="mt-0.5 max-w-64 text-xs leading-5 text-primary-500">{row.detail}</p>
        </div>
      ),
    },
    {
      key: 'references',
      label: 'References',
      render: (row) => (
        <div className="min-w-0 text-xs">
          <p className="truncate font-semibold text-primary-800">
            {row.transactionRef || 'No transaction'}
          </p>
          <p className="mt-0.5 truncate text-primary-400">Booking {row.bookingRef}</p>
          <p className="mt-0.5 truncate text-primary-400">{row.paymentMethod || 'â€”'}</p>
        </div>
      ),
    },
    {
      key: 'route',
      label: 'Trip',
      render: (row) => (
        <div className="min-w-0 text-xs">
          <p className="max-w-44 truncate font-medium text-primary-800">{row.route}</p>
          <p className="mt-0.5 max-w-44 truncate text-primary-400">{row.company}</p>
        </div>
      ),
    },
    {
      key: 'amount',
      label: 'Amount',
      render: (row) => (
        <div className="text-xs">
          <p className="font-semibold text-primary-900">{formatCurrency(row.amount)}</p>
          <p className="mt-0.5 text-primary-400">Expected {formatCurrency(row.expectedAmount)}</p>
          {row.delta ? (
            <p className="mt-0.5 font-medium text-rose-600">Delta {formatCurrency(row.delta)}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <div className="space-y-1">
          <StatusBadge status={row.paymentStatus} />
          <p className="text-[10px] font-semibold uppercase tracking-wide text-primary-400">
            Booking {row.bookingStatus}
          </p>
        </div>
      ),
    },
    {
      key: 'createdAt',
      label: 'Raised',
      render: (row) => (
        <span className="whitespace-nowrap text-xs text-primary-500">
          {formatDateTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'suggestedAction',
      label: 'Next step',
      render: (row) => (
        <p className="max-w-52 text-xs leading-5 text-primary-500">{row.suggestedAction}</p>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
              <Scale className="h-5 w-5" aria-hidden="true" />
            </span>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary-900">
              Payment reconciliation
            </h1>
          </div>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-primary-500">
            Match bookings, payments and refunds against gateway records. Running a reconciliation
            records an audit entry and never changes payment data.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading || running}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
          <Button size="sm" onClick={run} disabled={running}>
            <Play className="h-4 w-4" aria-hidden="true" />
            {running ? 'Reconciling...' : 'Run reconciliation'}
          </Button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <span className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice('')}
            className="text-xs font-bold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}
      {error && <ErrorMessage message={error} onRetry={load} />}

      {loading && !data ? (
        <div className="rounded-2xl border border-primary-100 bg-white shadow-card">
          <LoadingSpinner label="Matching payments and bookings..." />
        </div>
      ) : data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat) => (
              <StatsCard key={stat.label} stat={stat} />
            ))}
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.7fr_1fr]">
            <section className="overflow-hidden rounded-2xl border border-primary-100 bg-white shadow-card">
              <div className="flex flex-col gap-2 border-b border-primary-100 p-3 sm:p-4">
                <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
                  <div className="flex-1">
                    <Input
                      icon={Search}
                      placeholder="Search reference, booking or route"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      aria-label="Search reconciliation exceptions"
                    />
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={severity}
                      onChange={(event) => setSeverity(event.target.value)}
                      aria-label="Filter by severity"
                      className="h-11 flex-1 rounded-xl border border-primary-200 bg-white px-3 text-sm font-medium text-primary-700 outline-none focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15 lg:flex-none"
                    >
                      <option value="">All severities</option>
                      {(data.filters?.severities || []).map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                    <select
                      value={type}
                      onChange={(event) => setType(event.target.value)}
                      aria-label="Filter by exception type"
                      className="h-11 flex-1 rounded-xl border border-primary-200 bg-white px-3 text-sm font-medium text-primary-700 outline-none focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15 lg:flex-none"
                    >
                      <option value="">All types</option>
                      {(data.filters?.types || []).map((option) => (
                        <option key={option} value={option}>
                          {humanise(option)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <p className="text-xs font-medium text-primary-400">
                  Showing {filtered.length} of {data.summary.exceptionCount} exception
                  {data.summary.exceptionCount === 1 ? '' : 's'}
                  {data.ranAt ? ` Â· Last run ${formatDateTime(data.ranAt)}` : ''}
                </p>
              </div>

              <DataTable
                columns={columns}
                rows={filtered}
                loading={loading}
                emptyTitle="No reconciliation exceptions"
                emptyMessage={
                  search || severity || type
                    ? 'Try clearing the filters to see the full reconciliation result.'
                    : 'All captured payments currently match their bookings and refund states.'
                }
              />
            </section>

            <div className="space-y-5">
              <section className="rounded-2xl border border-primary-100 bg-white p-4 shadow-card sm:p-5">
                <h2 className="font-display text-lg font-bold text-primary-900">By payment method</h2>
                <p className="mt-0.5 text-xs text-primary-500">Successful captured amounts.</p>
                <div className="mt-4 space-y-2.5">
                  {data.byMethod.length === 0 ? (
                    <p className="rounded-xl bg-surface-muted px-3 py-6 text-center text-xs text-primary-500">
                      No successful payments in this scope.
                    </p>
                  ) : (
                    data.byMethod.map((method) => (
                      <div
                        key={method.method}
                        className="flex items-center justify-between rounded-xl bg-surface-muted px-3 py-2.5"
                      >
                        <div>
                          <p className="text-sm font-semibold text-primary-900">
                            {humanise(method.method)}
                          </p>
                          <p className="text-xs text-primary-400">
                            {method.count} payment{method.count === 1 ? '' : 's'}
                          </p>
                        </div>
                        <span className="text-sm font-bold text-primary-900">
                          {formatCurrency(method.amount)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </section>

              <section className="rounded-2xl border border-primary-100 bg-white p-4 shadow-card sm:p-5">
                <h2 className="font-display text-lg font-bold text-primary-900">By company</h2>
                <p className="mt-0.5 text-xs text-primary-500">Highest captured volume first.</p>
                <div className="mt-4 space-y-2.5">
                  {data.byCompany.length === 0 ? (
                    <p className="rounded-xl bg-surface-muted px-3 py-6 text-center text-xs text-primary-500">
                      No company payment activity in this scope.
                    </p>
                  ) : (
                    data.byCompany.map((company) => (
                      <div
                        key={company.company}
                        className="flex items-center justify-between rounded-xl bg-surface-muted px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-primary-900">
                            {company.company}
                          </p>
                          <p className="text-xs text-primary-400">
                            {company.count} payment{company.count === 1 ? '' : 's'}
                          </p>
                        </div>
                        <span className="shrink-0 text-sm font-bold text-primary-900">
                          {formatCurrency(company.amount)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </section>

              <section className="rounded-2xl border border-primary-100 bg-white p-4 shadow-card sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-primary-900">
                      Gateway webhooks
                    </h2>
                    <p className="mt-0.5 text-xs text-primary-500">Most recent provider events.</p>
                  </div>
                  <span className="rounded-full bg-primary-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-primary-600">
                    {data.summary.webhooks.total} total
                  </span>
                </div>
                {data.recentWebhooks.length === 0 ? (
                  <p className="mt-4 rounded-xl bg-surface-muted px-3 py-6 text-center text-xs text-primary-500">
                    No webhook events have been received.
                  </p>
                ) : (
                  <div className="mt-4 space-y-2">
                    {data.recentWebhooks.map((event) => (
                      <div
                        key={event.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-primary-100 px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-primary-800">
                            {event.provider} Â· {event.eventId}
                          </p>
                          <p className="mt-0.5 text-[11px] text-primary-400">
                            {formatDateTime(event.receivedAt)}
                          </p>
                        </div>
                        <StatusBadge status={event.status} />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
