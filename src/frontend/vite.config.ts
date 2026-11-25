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
        navigateFallbackDenylist: [/^\/v1\//],
        cleanupOutdatedCaches: true, clientsClaim: true,
        // Menu is read-heavy and changes rarely: serve instantly, refresh in the background.
        runtimeCaching: [{ urlPattern: /\/v1\/outlets\/[^/]+\/menu$/, handler: 'StaleWhileRevalidate', options: { cacheName: 'menu' } }],
      },
    }),
  ],
  server: { port: 5173, proxy: { '/v1': 'http://localhost:3000' } },
  build: { target: 'es2022' },
  test: { environment: 'jsdom' },
});
