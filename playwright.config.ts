import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.PORT ?? 4173);
const URL = `http://localhost:${PORT}/ForestIdle/`;
// Sous Windows, le rendu passe par la carte graphique ; ailleurs, par le rendu logiciel de Chromium.
const gpu = process.platform === 'win32' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const chromium = { browserName: 'chromium' as const, launchOptions: { args: gpu } };
const phone = { hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  timeout: 45_000,
  expect: { timeout: 8000 },
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: URL, locale: 'fr-FR', trace: 'retain-on-failure' },
  webServer: { command: 'npx tsx scripts/serve.ts', env: { PORT: String(PORT) }, url: URL, reuseExistingServer: false },
  projects: [
    { name: 'mobile', testIgnore: /navigateurs/, use: { ...chromium, ...phone, viewport: { width: 360, height: 800 } } },
    { name: 'desktop', testIgnore: /navigateurs/, use: { ...chromium, viewport: { width: 1440, height: 900 } } },
    { name: 'paysage', testMatch: /interface/, use: { ...chromium, ...phone, viewport: { width: 800, height: 360 } } },
    { name: 'webkit-iphone', testMatch: /navigateurs/, use: { ...devices['iPhone 14'] } },
    { name: 'firefox', testMatch: /navigateurs/, use: { browserName: 'firefox', viewport: { width: 1280, height: 800 } } },
  ],
});
