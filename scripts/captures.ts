/**
 * Refait les captures du README et du manifeste, à partir de vraies parties jouées par le simulateur.
 * Usage : npm run build && npm run captures
 */
import { mkdir } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import sharp from 'sharp';
import { exportSave } from '../src/core/save';
import { play, PROFILES } from '../sim/player';
import type { Hook } from '../tests/e2e/jeu';
import { serve } from './serve';

declare const window: { clairbois: Hook };

const PHONE = { width: 360, height: 800, scale: 2 }, DESKTOP = { width: 1440, height: 900, scale: 1 };
/** `minutes` : âge de la partie. `snow` : avec prestiges et voyage, arrivée sur les terres enneigées vers 2 h 30. */
interface Shot { file: string; size: typeof PHONE; minutes: number; snow?: boolean; act?: (page: Page) => Promise<void> }

const open = (tab: string) => async (page: Page) => { const b = page.locator(`[data-tab="${tab}"]`); if (!(await b.getAttribute('class'))!.includes('on')) await b.click(); };
const map = async (page: Page) => { await page.locator('#map').click(); };
const zone = (id: string) => (page: Page) => page.evaluate((v) => window.clairbois.app.goTo(v as never), id);

const SHOTS: Shot[] = [
  { file: 'docs/captures/mobile-1-debut.webp', size: PHONE, minutes: 0 },
  { file: 'docs/captures/mobile-2-village.webp', size: PHONE, minutes: 45, act: zone('clairiere') },
  { file: 'docs/captures/mobile-3-equipe.webp', size: PHONE, minutes: 20, act: async (p) => { await open('equipe')(p); await p.locator('[data-group="planches"]').evaluate((e) => e.scrollIntoView({ block: 'start' })); } },
  { file: 'docs/captures/mobile-4-commandes.webp', size: PHONE, minutes: 45, act: open('commandes') },
  { file: 'docs/captures/mobile-5-carte.webp', size: PHONE, minutes: 200, snow: true, act: map },
  { file: 'docs/captures/mobile-6-neige.webp', size: PHONE, minutes: 200, snow: true, act: zone('clairiere') },
  { file: 'docs/captures/bureau-1-village.webp', size: DESKTOP, minutes: 75, act: zone('clairiere') },
  { file: 'docs/captures/bureau-2-neige.webp', size: DESKTOP, minutes: 200, snow: true, act: zone('clairiere') },
  { file: 'public/captures/etroit.webp', size: PHONE, minutes: 45, act: zone('clairiere') },
  { file: 'public/captures/large.webp', size: DESKTOP, minutes: 45, act: zone('clairiere') },
];

const saves = new Map<string, string>(), keyOf = (s: Shot) => `${s.minutes}${s.snow ? ' neige' : ''}`;
for (const s of SHOTS) {
  if (!s.minutes || saves.has(keyOf(s))) continue;
  const { state } = play(PROFILES[1]!, s.minutes * 60, s.snow ? { prestige: true, travel: true } : {}).game;
  saves.set(keyOf(s), exportSave({ ...state, settled: true, tutorial: 99, bonus: null, boosts: { frenzy: 0, boost: 0 }, savedAt: Date.now() }));
}

const server = await serve({ root: resolve('dist'), base: '/ForestIdle/', port: 0 });
const url = `http://localhost:${(server.address() as AddressInfo).port}/ForestIdle/#test`;
const browser = await chromium.launch({ args: process.platform === 'win32' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : [] });
for (const dir of ['docs/captures', 'public/captures']) await mkdir(dir, { recursive: true });

async function capture(s: Shot): Promise<void> {
  const mobile = s.size === PHONE;
  const context = await browser.newContext({ viewport: { width: s.size.width, height: s.size.height }, deviceScaleFactor: s.size.scale, hasTouch: mobile, isMobile: mobile, locale: 'fr-FR' });
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForFunction(() => window.clairbois);
  await page.locator('#map-go').click();
  const code = saves.get(keyOf(s));
  if (code) {
    await page.locator('#settings').click();
    await page.getByRole('button', { name: 'Importer' }).click();
    await page.locator('#import-code').fill(code);
    await page.getByRole('button', { name: 'Importer' }).click();
  }
  await s.act?.(page);
  // Le temps que les ouvriers se mettent en route et que les messages disparaissent.
  await page.waitForTimeout(code ? 4500 : 2000);
  await sharp(await page.screenshot()).webp({ quality: 86 }).toFile(s.file);
  console.log(s.file);
  await context.close();
}
// Cinq pages à la fois : rapide sans saturer la carte graphique.
for (let i = 0; i < SHOTS.length; i += 5) await Promise.all(SHOTS.slice(i, i + 5).map(capture));
await browser.close();
server.close();
