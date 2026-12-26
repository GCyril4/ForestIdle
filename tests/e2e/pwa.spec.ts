import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { serve } from '../../scripts/serve';
import { chopUntil, expect, open, rich, started, test } from './jeu';

test('manifeste complet, chemins relatifs au sous-dossier, icônes présentes', async ({ page, request }) => {
  await open(page);
  const href = await page.evaluate(() => document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!.href);
  expect(href).toContain('/ForestIdle/');
  const m = await (await request.get(href)).json();
  expect(m).toMatchObject({ short_name: 'Clairbois', display: 'standalone', start_url: './', scope: './', lang: 'fr' });
  expect(m.icons.map((i: { purpose: string }) => i.purpose)).toEqual(expect.arrayContaining(['any', 'maskable']));
  const touch = await page.evaluate(() => document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')!.href);
  for (const url of [touch, ...m.icons.map((i: { src: string }) => new URL(i.src, href).href)]) {
    const r = await request.get(url);
    expect(r.status(), url).toBe(200);
    expect(r.headers()['content-type']).toBe('image/png');
  }
});

test('Chromium juge le jeu installable', async ({ page, context }) => {
  await open(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  const cdp = await context.newCDPSession(page);
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  // Les contextes de test sont en navigation privée, où l'installation est toujours refusée.
  expect(installabilityErrors.filter((e) => e.errorId !== 'in-incognito')).toEqual([]);
});

test('le jeu démarre et garde la partie hors ligne', async ({ page, context }) => {
  await open(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await expect.poll(() => page.evaluate(async () => { let n = 0; for (const k of await caches.keys()) n += (await (await caches.open(k)).keys()).length; return n; })).toBeGreaterThan(10);
  await rich(page);
  await page.evaluate(() => window.clairbois.save());
  await context.setOffline(true);
  await page.reload();
  await started(page);
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);
  expect(await page.evaluate(() => window.clairbois.game.state.producers.apprenti)).toBe(12);
  await chopUntil(page, () => window.clairbois.game.state.stats.treesFelled >= 1);
  // Aussi depuis l'adresse sans paramètre, comme au lancement depuis l'icône.
  await page.goto('./');
  await expect(page.locator('#coins')).toBeVisible();
  await expect(page.locator('html')).toHaveClass(/ready/);
});

for (const visit of ['première visite', 'visite suivante']) test(`une nouvelle version est proposée, puis installée sans perdre la partie (${visit})`, async ({ page }) => {
  let version = 1;
  const server = await serve({ root: resolve('dist'), base: '/jeu/', port: 0, transform: (name, body) => (name === 'sw.js' && version > 1 ? Buffer.concat([body, Buffer.from(`\n// version ${version}`)]) : body) });
  try {
    await open(page, `http://localhost:${(server.address() as AddressInfo).port}/jeu/#test`);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    if (visit === 'visite suivante') { await page.reload(); await started(page); expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true); }
    await rich(page);
    version = 2;
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r!.update()).then(() => undefined));
    const toast = page.locator('.toast.sticky', { hasText: 'Nouvelle version prête' });
    await expect(toast).toBeVisible();
    await Promise.all([page.waitForEvent('load'), toast.getByRole('button', { name: 'Mettre à jour' }).click()]);
    await started(page);
    expect(await page.evaluate(() => window.clairbois.game.state.producers.apprenti)).toBe(12);
    await expect(page.locator('.toast.sticky')).toHaveCount(0);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test('le bouton Installer suit l\'invite du navigateur', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: () => { document.title = 'invite'; return Promise.resolve(); }, userChoice: Promise.resolve({ outcome: 'accepted' }) });
    window.dispatchEvent(e);
  });
  await page.locator('#install').click();
  await expect(page).toHaveTitle('invite');
  await expect(page.locator('#install')).toBeHidden();
});
