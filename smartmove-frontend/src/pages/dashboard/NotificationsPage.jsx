import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import * as dashboardService from '../../services/dashboard.service';
import { timeAgo } from '../../utils/format';
import Button from '../../components/common/Button';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ErrorMessage from '../../components/common/ErrorMessage';
import PushNotificationSettings from '../../pwa/PushNotificationSettings';
import '../../styles/pages/notifications-page.css';

export default function NotificationsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const summary = await dashboardService.getSummary();
      setItems(summary.notifications?.items || []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(
    () => (filter === 'unread' ? items.filter((item) => !item.isRead) : items),
    [items, filter],
  );
  const unreadCount = items.filter((item) => !item.isRead).length;

  async function markAll() {
    setBusyId('all');
    setError('');
    try {
      await dashboardService.performAction('notifications.read');
      setItems((current) => current.map((item) => ({ ...item, isRead: true })));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId(null);
    }
  }

  async function markOne(id) {
    setBusyId(id);
    setError('');
    try {
      await dashboardService.performAction('notifications.read-one', { id });
      setItems((current) => current.map((item) => (item.id === id ? { ...item, isRead: true } : item)));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary-900">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-primary-500">
            Updates for {user?.fullName} and your current role.
          </p>
        </div>
        <Button size="sm" onClick={markAll} disabled={unreadCount === 0 || busyId === 'all'}>
          <CheckCheck className="h-4 w-4" />
          {busyId === 'all' ? 'Marking...' : 'Mark all read'}
        </Button>
      </div>

      {error && <ErrorMessage message={error} onRetry={load} />}

      <PushNotificationSettings />

      <section className="overflow-hidden rounded-2xl border border-primary-100 bg-white shadow-card">
        <div className="flex items-center gap-2 border-b border-primary-100 p-3">
          {['all', 'unread'].map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setFilter(option)}
              className={`rounded-lg px-3 py-2 text-xs font-bold capitalize transition ${
                filter === option
                  ? 'bg-primary-900 text-white'
                  : 'bg-primary-50 text-primary-600 hover:bg-primary-100'
              }`}
            >
              {option}
              {option === 'unread' && unreadCount > 0 ? ` (${unreadCount})` : ''}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex min-h-64 items-center justify-center">
            <LoadingSpinner label="Loading notifications..." />
          </div>
        ) : visible.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-50 text-primary-400">
              <Bell className="h-6 w-6" />
            </span>
            <h2 className="mt-4 font-display text-base font-bold text-primary-900">
              {filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
            </h2>
            <p className="mt-1 max-w-sm text-sm text-primary-500">
              Booking, payment, refund and support updates will appear here.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-primary-50">
            {visible.map((notification) => (
              <li
                key={notification.id}
                className={`flex gap-3 px-4 py-4 sm:px-5 ${
                  notification.isRead ? 'bg-white' : 'bg-secondary-50/40'
                }`}
              >
                <span
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    notification.isRead
                      ? 'bg-primary-50 text-primary-400'
                      : 'bg-secondary-100 text-secondary-600'
                  }`}
                >
                  <Bell className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-sm font-bold text-primary-900">{notification.title}</p>
                    <span className="text-[11px] text-primary-400">
                      {timeAgo(notification.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm leading-6 text-primary-500">{notification.message}</p>
                  <div className="mt-2 flex items-center gap-3">
                    {notification.channel && (
                      <span className="text-[10px] font-bold uppercase tracking-wide text-primary-400">
                        {notification.channel.replaceAll('_', ' ')}
                      </span>
                    )}
                    {!notification.isRead && (
                      <button
                        type="button"
                        onClick={() => markOne(notification.id)}
                        disabled={busyId === notification.id}
                        className="text-xs font-semibold text-secondary-600 hover:underline disabled:opacity-50"
                      >
                        {busyId === notification.id ? 'Marking...' : 'Mark as read'}
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
