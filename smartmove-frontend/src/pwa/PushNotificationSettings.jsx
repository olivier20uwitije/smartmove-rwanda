import { useEffect, useState } from 'react';
import { BellOff, BellRing, CheckCircle2, Info, Loader2 } from 'lucide-react';
import {
  disablePushNotifications,
  enablePushNotifications,
  getExistingSubscription,
  getNotificationPermission,
  isPushConfigured,
  isPushSupported,
} from '../services/push.service';

export default function PushNotificationSettings() {
  const [supported] = useState(isPushSupported);
  const [configured] = useState(isPushConfigured);
  const [permission, setPermission] = useState(getNotificationPermission);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    getExistingSubscription().then((subscription) => {
      if (active) setSubscribed(Boolean(subscription));
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleEnable() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await enablePushNotifications();
      setSubscribed(true);
      setPermission(getNotificationPermission());
      setMessage('Push notifications are now enabled on this device.');
    } catch (requestError) {
      setError(requestError.message);
      setPermission(getNotificationPermission());
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await disablePushNotifications();
      setSubscribed(false);
      setMessage('Push notifications are disabled on this device.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  if (!supported) {
    return (
      <section className="rounded-2xl border border-primary-100 bg-white p-4 shadow-card">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-400">
            <BellOff className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-sm font-bold text-primary-900">Device notifications</h2>
            <p className="mt-1 text-xs leading-5 text-primary-500">
              This browser does not support push notifications. Booking and payment updates still
              appear in your SmartMove notifications feed.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-primary-100 bg-white p-4 shadow-card">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary-50 text-secondary-600">
            <BellRing className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-sm font-bold text-primary-900">Device notifications</h2>
            <p className="mt-1 max-w-lg text-xs leading-5 text-primary-500">
              Get booking, payment and trip updates on this device. Permission is only requested
              when you choose to enable notifications.
            </p>
          </div>
        </div>

        {configured ? (
          subscribed ? (
            <button
              type="button"
              onClick={handleDisable}
              disabled={busy}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-xl border border-primary-200 bg-white px-3.5 text-sm font-semibold text-primary-800 transition hover:bg-primary-50 disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellOff className="h-4 w-4" />}
              Disable
            </button>
          ) : (
            <button
              type="button"
              onClick={handleEnable}
              disabled={busy || permission === 'denied'}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-xl bg-secondary-500 px-3.5 text-sm font-semibold text-white transition hover:bg-secondary-600 disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />}
              Enable
            </button>
          )
        ) : (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-primary-50 px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-primary-500">
            <Info className="h-3.5 w-3.5" aria-hidden="true" /> Not configured
          </span>
        )}
      </div>

      {!configured && (
        <p className="mt-3 rounded-xl bg-surface-muted px-3 py-2 text-[11px] leading-5 text-primary-500">
          Web Push delivery is prepared on the client. It activates once the deployment provides a
          VAPID public key and a secure subscription endpoint on the backend.
        </p>
      )}

      {permission === 'denied' && configured && (
        <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-[11px] leading-5 text-rose-700">
          Notifications are blocked for SmartMove in this browser. Allow notifications in your
          browser or device settings, then reload the app.
        </p>
      )}

      {message && (
        <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> {message}
        </p>
      )}
      {error && <p className="mt-3 text-xs font-semibold text-rose-600">{error}</p>}
    </section>
  );
}
