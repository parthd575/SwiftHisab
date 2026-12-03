import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    vue(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt', // the app, not the plugin, decides when to activate and reload (src/shared/lib/updates.ts)
      injectRegister: false, // registered by hand in src/shared/lib/updates.ts so it can poll for new deployments
      manifest: {
        name: 'SwiftHisab', short_name: 'SwiftHisab', description: 'Fast GST billing, stock and reports for restaurants, kirana stores and garages', display: 'standalone', orientation: 'any',
        background_color: '#F7F4EE', theme_color: '#A16207', start_url: '/',
        icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
      },
      workbox: {
        cleanupOutdatedCaches: true, clientsClaim: true,
        // Menu is read-heavy and changes rarely: serve instantly, refresh in the background.
        runtimeCaching: [
          // Matched on the path: the API is on another origin, where Workbox ignores a RegExp that doesn't match from the start of the URL.
          { urlPattern: ({ url }) => /^\/v1\/outlets\/[^/]+\/menu$/.test(url.pathname), handler: 'StaleWhileRevalidate', options: { cacheName: 'menu' } },
          // The barcode reader for phones without a built-in one: too big to make every device download up front, kept once fetched.
          { urlPattern: /\/assets\/zxing_reader-.*\.wasm$/, handler: 'CacheFirst', options: { cacheName: 'scanner', expiration: { maxEntries: 2 } } },
        ],
      },
    }),
  ],
  server: { port: 5173 },
  build: { target: 'es2022' },
  test: { environment: 'jsdom' },
});
