import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  build: {
    rollupOptions: {
      // Firebase in its own file: it changes rarely, so the phone keeps it cached across app updates.
      output: { manualChunks: (id) => (id.includes('node_modules/@firebase') || id.includes('node_modules/firebase') ? 'firebase' : undefined) },
    },
    chunkSizeWarningLimit: 900,
  },
  plugins: [
    vue(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png'],
      manifest: {
        name: 'Ride Ledger',
        short_name: 'Ride Ledger',
        description: 'Fuel and running costs for your bike.',
        theme_color: '#c2571a',
        background_color: '#141312',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg}'],
        // Firebase sign-in pages must always come from the network.
        navigateFallbackDenylist: [/^\/__\//],
      },
    }),
  ],
})
