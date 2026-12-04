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
        background_color: '#EAF0EB', theme_color: '#0B3327', start_url: '/',
        icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2}'],
        cleanupOutdatedCaches: true, clientsClaim: true,
        // Prices and stock must be current, so the menu comes from the network; the saved copy covers offline and slow lines.
        runtimeCaching: [
          // Matched on the path: the API is on another origin, where Workbox ignores a RegExp that doesn't match from the start of the URL.
          { urlPattern: ({ url }) => /^\/v1\/outlets\/[^/]+\/menu$/.test(url.pathname), handler: 'NetworkFirst', options: { cacheName: 'menu', networkTimeoutSeconds: 3 } },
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
