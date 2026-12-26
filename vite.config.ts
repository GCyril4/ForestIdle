import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Chemins relatifs : le même build marche à la racine d'un domaine ou dans un sous-dossier (GitHub Pages).
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  plugins: [
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        name: 'Clairbois, le jeu forestier',
        short_name: 'Clairbois',
        description: 'Coupez, sciez, vendez et faites grandir votre clairière. Jouable hors ligne.',
        lang: 'fr',
        dir: 'ltr',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#6e4424',
        theme_color: '#6e4424',
        categories: ['games', 'entertainment'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // Affichées par Chrome et Edge dans la fenêtre d'installation.
        screenshots: [
          { src: 'captures/etroit.webp', sizes: '720x1600', type: 'image/webp', form_factor: 'narrow', label: 'Le village sur téléphone' },
          { src: 'captures/large.webp', sizes: '1440x900', type: 'image/webp', form_factor: 'wide', label: 'Le village sur ordinateur' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{html,js,css,svg,png,webp,webmanifest}'],
        globIgnores: ['captures/**'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: { include: ['tests/unit/**/*.test.ts'] },
});
