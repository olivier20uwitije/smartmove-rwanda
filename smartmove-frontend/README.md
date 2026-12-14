# SmartMove Rwanda — Frontend

React + Vite frontend for the SmartMove Rwanda bus ticketing platform.

## Progressive Web App

- Installable PWA powered by `vite-plugin-pwa` (Workbox `generateSW`).
- Manifest: `/manifest.webmanifest`; icons live in `public/`.
- Service worker: `/sw.js` with automatic updates, app-shell precaching and cleanup of outdated caches.
- Only the app shell, static CSS/JS, fonts, approved public images and `offline.html` are cached.
- API responses, auth tokens, bookings, payments, private dashboards and QR ticket data are never cached.
- Offline handling: in-app offline screen (`src/pwa/OfflineGate.jsx`) plus `public/offline.html` fallback.
- Regenerate branded icons with:
  `powershell -File scripts/generate-pwa-icons.ps1`

## Web Push (requires additional backend work)

The frontend push UI is prepared but stays disabled until the following exist:

1. VAPID keys generated securely (private key must stay on the server).
2. Public key provided at build time via `VITE_VAPID_PUBLIC_KEY`.
3. Authenticated backend endpoints to store/validate subscriptions and to send notifications.

Until then, the notifications page shows "Not configured" and notification permission is never requested automatically.

## Environment variables

- `VITE_API_BASE_URL` — backend API base URL including `/api`.
- `VITE_VAPID_PUBLIC_KEY` — optional public VAPID key (never a private key).
