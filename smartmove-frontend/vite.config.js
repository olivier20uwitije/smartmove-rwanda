import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      manifest: {
        id: '/',
        name: 'SmartMove Rwanda',
        short_name: 'SmartMove',
        description:
          'SmartMove Rwanda is a modern bus transportation and online ticket booking platform that connects passengers with transport companies across Rwanda.',
        lang: 'en',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        orientation: 'portrait-primary',
        theme_color: '#172337',
        background_color: '#ffffff',
        categories: ['travel', 'transportation', 'business'],
        icons: [
          { src: '/pwa-72x72.png', sizes: '72x72', type: 'image/png', purpose: 'any' },
          { src: '/pwa-96x96.png', sizes: '96x96', type: 'image/png', purpose: 'any' },
          { src: '/pwa-128x128.png', sizes: '128x128', type: 'image/png', purpose: 'any' },
          { src: '/pwa-144x144.png', sizes: '144x144', type: 'image/png', purpose: 'any' },
          { src: '/pwa-152x152.png', sizes: '152x152', type: 'image/png', purpose: 'any' },
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-384x384.png', sizes: '384x384', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/maskable-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          {
            name: 'Search trips',
            short_name: 'Search',
            description: 'Find and book available buses across Rwanda',
            url: '/trips',
            icons: [{ src: '/pwa-96x96.png', sizes: '96x96' }],
          },
          {
            name: 'Bus routes',
            short_name: 'Routes',
            description: 'Browse popular SmartMove routes',
            url: '/routes',
            icons: [{ src: '/pwa-96x96.png', sizes: '96x96' }],
          },
          {
            name: 'Contact support',
            short_name: 'Support',
            description: 'Reach the SmartMove Rwanda team',
            url: '/contact',
            icons: [{ src: '/pwa-96x96.png', sizes: '96x96' }],
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,ico,png,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/uploads\//],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ request, url }) =>
              request.destination === 'image' &&
              url.origin === self.location.origin &&
              /\.(?:png|jpe?g|webp|gif|avif)$/i.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'smartmove-public-images',
              expiration: { maxEntries: 60, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'smartmove-google-fonts-stylesheets',
              expiration: { maxEntries: 10, maxAgeSeconds: 365 * 24 * 60 * 60 },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'smartmove-google-fonts-webfonts',
              expiration: { maxEntries: 30, maxAgeSeconds: 365 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    strictPort: true,
  },
});
