/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
// Shown in Profil, so the owner can tell which deploy a phone runs: package version, build date, commit.
const commit = process.env.GITHUB_SHA?.slice(0, 7);
const appVersion = [pkg.version, new Date().toISOString().slice(0, 10), commit].filter(Boolean).join(' · ');

export default defineConfig({
  base: '/ingliz-app/',
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  build: {
    // Keep data/ files as separate (precached) JSON assets rather than inlining them.
    assetsInlineLimit: 0,
  },
  plugins: [
    VitePWA({
      // 'prompt': a waiting update is applied by src/app/update.ts only when no lesson is on screen.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/*.png'],
      manifest: {
        name: 'Inglizcha',
        short_name: 'Inglizcha',
        description: 'Ingliz tilini noldan oʻrganing',
        lang: 'uz',
        dir: 'ltr',
        start_url: '/ingliz-app/',
        scope: '/ingliz-app/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f6f7fb',
        theme_color: '#2f6fde',
        categories: ['education'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,json,webmanifest}'],
        navigateFallback: '/ingliz-app/index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
