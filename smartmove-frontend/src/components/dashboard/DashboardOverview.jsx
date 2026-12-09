import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CalendarClock, CheckCheck, RefreshCw } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import * as dashboardService from '../../services/dashboard.service';
import { getIcon } from '../../utils/icons';
import { timeAgo } from '../../utils/format';
import Button from '../common/Button';
import LoadingSpinner from '../common/LoadingSpinner';
import ErrorMessage from '../common/ErrorMessage';
import StatsCard from './StatsCard';
import DashboardCharts from './DashboardCharts';
import RecentBookings from './RecentBookings';

export default function DashboardOverview() {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [marking, setMarking] = useState(false);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await dashboardService.getSummary();
      setSummary(result);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  async function markAllRead() {
    setMarking(true);
    try {
      await dashboardService.performAction('notifications.read');
      setSummary((current) =>
        current
          ? {
              ...current,
              notifications: {
                unreadCount: 0,
                items: current.notifications.items.map((item) => ({ ...item, isRead: true })),
              },
            }
          : current,
      );
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setMarking(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingSpinner label="Loading your dashboard..." />
      </div>
    );
  }

  if (error && !summary) {
    return (
      <div className="space-y-4">
        <ErrorMessage message={error} />
        <Button variant="outline" onClick={loadSummary}>
          <RefreshCw className="h-4 w-4" /> Try again
        </Button>
      </div>
    );
  }

  if (!summary) {
    return null;
  }

  const notifications = summary.notifications || { items: [], unreadCount: 0 };

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-3xl bg-primary-900 p-5 text-white shadow-lift sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-secondary-300">
              {summary.role?.label || user?.role?.label}
            </p>
            <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
              Welcome back, {user?.fullName?.split(' ')[0] || 'there'}.
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-primary-200">
              {summary.role?.description || 'Your role-based workspace is ready.'}
            </p>
            {summary.company && (
              <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-secondary-100">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {summary.company.name}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="white"
              size="sm"
              onClick={loadSummary}
              className="!bg-white/10 !text-white hover:!bg-white/20"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </Button>
            {(summary.quickActions || []).slice(0, 2).map((action) => {
              const Icon = getIcon(action.icon);
              return (
                <Button key={action.label} variant="secondary" size="sm" to={action.to}>
                  <Icon className="h-4 w-4" /> {action.label}
                </Button>
              );
            })}
          </div>
        </div>
      </section>

      {error && <ErrorMessage message={error} />}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(summary.stats || []).map((stat) => (
          <StatsCard key={stat.key} stat={stat} />
        ))}
      </section>

      {summary.quickActions?.length > 0 && (
        <section className="rounded-2xl border border-primary-100 bg-white p-4 shadow-card sm:p-5">
          <h2 className="font-display text-base font-bold text-primary-900">Quick actions</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {summary.quickActions.map((action) => {
              const Icon = getIcon(action.icon);
              return (
                <Link
                  key={action.label}
                  to={action.to}
                  className="group flex items-center gap-3 rounded-xl border border-primary-100 px-3.5 py-3 text-sm font-semibold text-primary-700 transition hover:border-secondary-200 hover:bg-secondary-50 hover:text-secondary-800"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-50 text-primary-500 transition group-hover:bg-white group-hover:text-secondary-600">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  {action.label}
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <DashboardCharts charts={summary.charts || []} />

      <div className="grid gap-4 xl:grid-cols-2">
        <RecentBookings activities={summary.recentActivities || []} />

        <section className="rounded-2xl border border-primary-100 bg-white p-4 shadow-card sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-bold text-primary-900">Notifications</h2>
              {notifications.unreadCount > 0 && (
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                  {notifications.unreadCount} new
                </span>
              )}
            </div>
            {notifications.unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                disabled={marking}
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-secondary-600 transition hover:bg-secondary-50 disabled:opacity-50"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            )}
          </div>

          {notifications.items.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-primary-200 py-8 text-center">
              <Bell className="mx-auto h-5 w-5 text-primary-300" />
              <p className="mt-2 text-xs text-primary-400">You have no notifications.</p>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {notifications.items.slice(0, 5).map((notification) => (
                <li
                  key={notification.id}
                  className={`rounded-xl border px-3.5 py-3 ${
                    notification.isRead
                      ? 'border-primary-100 bg-white'
                      : 'border-secondary-100 bg-secondary-50/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-semibold text-primary-900">{notification.title}</p>
                    <span className="shrink-0 text-[10px] text-primary-400">
                      {timeAgo(notification.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-primary-500">{notification.message}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <p className="flex items-center justify-center gap-1.5 pb-2 text-[11px] text-primary-400">
        <CalendarClock className="h-3.5 w-3.5" />
        Live data refreshed {summary.generatedAt ? timeAgo(summary.generatedAt) : 'just now'}.
      </p>
    </div>
  );
}
