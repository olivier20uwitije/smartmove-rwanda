import { useEffect, useState } from 'react';
import { BusFront, RefreshCw, ShieldCheck, WifiOff } from 'lucide-react';

function readOnline() {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine;
}

export default function OfflineGate({ children }) {
  const [online, setOnline] = useState(readOnline);
  const [checking, setChecking] = useState(false);
  const [stillOffline, setStillOffline] = useState(false);

  useEffect(() => {
    function handleOnline() {
      setOnline(true);
      setStillOffline(false);
    }
    function handleOffline() {
      setOnline(false);
      setStillOffline(false);
    }

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  async function retryConnection() {
    setChecking(true);
    setStillOffline(false);
    await new Promise((resolve) => setTimeout(resolve, 400));
    const next = readOnline();
    setChecking(false);
    if (next) {
      window.location.reload();
      return;
    }
    setStillOffline(true);
    setOnline(false);
  }

  return (
    <>
      {children}
      {!online && (
        <div
          className="fixed inset-0 z-[100] overflow-y-auto bg-primary-950 px-4 py-10"
          role="alert"
          aria-live="polite"
        >
          <div className="flex min-h-full items-center justify-center">
            <main className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-lift">
              <div className="bg-primary-900 px-6 py-5 text-white">
                <div className="inline-flex items-center gap-2.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-secondary-300">
                    <BusFront className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="leading-none">
                    <span className="block font-display text-lg font-extrabold tracking-tight">
                      SmartMove
                    </span>
                    <span className="mt-1 block text-[10px] font-bold uppercase tracking-[0.32em] text-secondary-300">
                      Rwanda
                    </span>
                  </span>
                </div>
              </div>

              <div className="px-6 py-7 text-center">
                <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-secondary-50 text-secondary-600">
                  <WifiOff className="h-8 w-8" aria-hidden="true" />
                </span>
                <h1 className="mt-4 font-display text-xl font-extrabold tracking-tight text-primary-900">
                  You are offline
                </h1>
                <p className="mt-2 text-sm leading-6 text-primary-500">
                  SmartMove needs an internet connection for live trips, bookings and payments.
                </p>

                <div className="mt-5 rounded-xl border border-primary-100 bg-surface-muted p-3 text-left">
                  <p className="flex items-start gap-2 text-xs leading-5 text-primary-500">
                    <ShieldCheck
                      className="mt-0.5 h-4 w-4 shrink-0 text-secondary-600"
                      aria-hidden="true"
                    />
                    <span>
                      Offline we never show fake trip availability or payment confirmations.
                      Reconnect to search buses, reserve seats and validate tickets safely.
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={retryConnection}
                  disabled={checking}
                  className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-secondary-500 px-5 text-sm font-semibold text-white transition hover:bg-secondary-600 disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  {checking ? 'Checking connection...' : 'Retry connection'}
                </button>

                {stillOffline && (
                  <p className="mt-3 text-xs font-semibold text-rose-600" role="status">
                    Still offline. Check your Wi-Fi or mobile data and try again.
                  </p>
                )}

                <p className="mt-4 text-[11px] leading-5 text-primary-400">
                  Pages you already opened may still be available from your device cache.
                </p>
              </div>
            </main>
          </div>
        </div>
      )}
    </>
  );
}
