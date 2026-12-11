import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const THEME_COLOR = '#1f8a5b'
const BACKGROUND_COLOR = '#f4f6f4'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      // Icons are generated from public/logo.svg at build time
      // (@vite-pwa/assets-generator, minimal-2023 sizes). Maskable and
      // apple-touch icons are padded with the brand green instead of white.
      pwaAssets: {
        image: 'public/logo.svg',
        preset: {
          transparent: {
            sizes: [64, 192, 512],
            favicons: [[48, 'favicon.ico']],
          },
          maskable: {
            sizes: [512],
            padding: 0.3,
            resizeOptions: { fit: 'contain', background: THEME_COLOR },
          },
          apple: {
            sizes: [180],
            padding: 0.12,
            resizeOptions: { fit: 'contain', background: THEME_COLOR },
          },
        },
        includeHtmlHeadLinks: true,
        overrideManifestIcons: true,
        injectThemeColor: false,
      },
      manifest: {
        name: 'Listology',
        short_name: 'Listology',
        description: 'A shared shopping list for two.',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        orientation: 'portrait',
        theme_color: THEME_COLOR,
        background_color: BACKGROUND_COLOR,
      },
      workbox: {
        // Precache the app shell. Supabase lives on another origin and is
        // deliberately NOT cached here: the app's own outbox/localStorage
        // cache handles offline data.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
})
