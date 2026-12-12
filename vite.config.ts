import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const pages = process.env.GITHUB_PAGES === '1';
const base = pages ? `/${process.env.PAGES_BASE || 'forma'}/` : '/';

export default defineConfig({
  base,
  // I font e le icone piccole sono incorporati nel CSS: il sito si pubblica con soli file di testo.
  build: { assetsInlineLimit: 100000 },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      devOptions: { enabled: false },
      includeAssets: ['favicon.svg', 'icon.svg'],
      manifest: {
        name: 'Forma',
        short_name: 'Forma',
        description: 'Disegna oggetti 3D prima di costruirli.',
        lang: 'it',
        dir: 'ltr',
        display: 'standalone',
        orientation: 'any',
        background_color: '#F3F2EE',
        theme_color: '#F3F2EE',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg}'],
        navigateFallback: `${base}index.html`,
      },
    }),
  ],
  server: { host: '127.0.0.1', port: 5173 },
  preview: { allowedHosts: true },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
