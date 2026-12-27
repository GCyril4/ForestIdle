import type { Page } from '@playwright/test';
import { expect, open, rich, snowy, started, test } from './jeu';

/** Commandes visibles trop petites pour le pouce, ou qui débordent de l'écran. */
const faults = (page: Page) => page.evaluate(() => {
  const out: string[] = [];
  const scope = document.querySelector('dialog[open]') ?? document.body;
  for (const el of scope.querySelectorAll<HTMLElement>('button, select, input, label.file')) {
    if (!el.checkVisibility({ visibilityProperty: true }) || el.closest('label.file') !== null && el.tagName === 'INPUT') continue;
    // Une case à cocher se touche par toute sa ligne.
    const target = el instanceof HTMLInputElement && el.type === 'checkbox' ? el.closest('label')! : el;
    const w = target.offsetWidth, h = target.offsetHeight, r = target.getBoundingClientRect();
    const name = el.id || el.getAttribute('aria-label') || el.textContent;
    if (w < 48 || h < 48) out.push(`${name} : ${w} x ${h}`);
    if (r.left < -1 || r.right > innerWidth + 1) out.push(`${name} déborde`);
  }
  for (const el of scope.querySelectorAll<HTMLElement>('.name strong, .line, .sub, .cost, .hire, .tag, .callout span, .group-top strong, .group-top b, .toast, .goal, .coins, .isle-label b, .isle-tag, .isle-box, .prize, .order-head strong')) {
    if (el.checkVisibility({ visibilityProperty: true }) && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') out.push(`texte coupé : ${el.textContent}`);
  }
  if (document.documentElement.scrollWidth > innerWidth) out.push('la page défile de côté');
  return out;
});

test('zones tactiles de 48 px et aucun débordement, sur les terres enneigées et la carte', async ({ page }) => {
  await page.goto('#test');
  await started(page);
  await page.waitForTimeout(400);
  expect(await faults(page), 'première carte').toEqual([]);
  await page.locator('#map-go').click();
  await snowy(page);
  await page.evaluate(() => { const { game } = window.clairbois; for (const x of ['bois', 'planches', 'sechage', 'vente'] as const) { game.state.coins = 9e14; game.hireForeman(x); } game.tick(30); });
  await expect(page.locator('#rush')).toBeVisible();
  for (const id of ['humides', 'etuve', 'planches'] as const) {
    await page.evaluate((b) => window.clairbois.app.signs.show(b), id);
    await page.waitForTimeout(400);
    expect(await faults(page), `fiche ${id}`).toEqual([]);
  }
  for (const tab of ['equipe', 'commandes']) {
    await page.evaluate((t) => window.clairbois.app.openTab(t as 'equipe'), tab);
    await page.waitForTimeout(450);
    expect(await faults(page), tab).toEqual([]);
  }
  await page.evaluate(() => { const { game } = window.clairbois; game.acceptOrder(2); });
  await page.waitForTimeout(400);
  expect(await faults(page), 'commande en cours').toEqual([]);
  await page.evaluate(() => window.clairbois.app.map.open());
  for (const id of ['tempere', 'enneige', 'tropical']) {
    await page.locator(`[data-isle="${id}"]`).click();
    await page.waitForTimeout(350);
    expect(await faults(page), `carte, ${id}`).toEqual([]);
  }
});

test('zones tactiles de 48 px et aucun débordement, dans tous les panneaux', async ({ page }) => {
  await open(page);
  expect(await faults(page), 'début de partie').toEqual([]);
  // Les postes à la main, avec leur opérateur à affecter.
  await page.evaluate(() => { const { game } = window.clairbois, s = game.state; s.tutorial = 99; s.wood = s.planks = 60; s.coins = 250; s.made.sawn = s.made.sold = 90; });
  await expect(page.locator('#hire-scierie')).toBeVisible();
  await page.waitForTimeout(300);
  expect(await faults(page), 'postes').toEqual([]);
  await rich(page);
  await page.evaluate(() => { const { game } = window.clairbois; game.state.coins = 8.88e11; game.state.seeds = game.state.seedsTotal = 240; game.state.run.coins = 9e11; game.invalidate(); });
  for (const id of ['bois', 'scierie', 'camion', 'ecorce'] as const) {
    await page.evaluate((b) => window.clairbois.app.signs.show(b), id);
    await page.waitForTimeout(400);
    expect(await faults(page), `fiche ${id}`).toEqual([]);
  }
  for (const tab of ['equipe', 'outils', 'foret', 'commandes', 'succes']) {
    const button = page.locator(`[data-tab="${tab}"]`);
    if (!(await button.getAttribute('class'))!.includes('on')) await button.click();
    await page.waitForTimeout(450);
    expect(await faults(page), tab).toEqual([]);
  }
  await page.locator('#settings').click();
  await page.waitForTimeout(400);
  expect(await faults(page), 'réglages').toEqual([]);
  await page.getByRole('button', { name: 'Importer' }).click();
  await page.waitForTimeout(400);
  expect(await faults(page), 'import').toEqual([]);
});

test('le son se coupe et le choix est gardé', async ({ page }) => {
  await open(page);
  await page.locator('#mute').click();
  await expect(page.locator('#mute')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.locator('#mute')).toHaveAttribute('aria-pressed', 'true');
});

test('le clavier suffit pour jouer', async ({ page }) => {
  await open(page);
  for (let i = 0; i < 6; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(40); }
  await page.keyboard.press('s');
  await page.waitForFunction(() => window.clairbois.game.canWork('camion'));
  await page.keyboard.press('v');
  expect(await page.evaluate(() => window.clairbois.game.state.stats.coinsAllTime)).toBeGreaterThan(0);
  await page.keyboard.press('3');
  await expect(page.locator('[data-tab="foret"]')).toHaveClass(/on/);
});

test('le rendu s\'arrête en arrière-plan', async ({ page }) => {
  await open(page);
  const frames = () => page.evaluate(() => window.clairbois.world.stage.renderer.info.render.frame);
  const hide = (hidden: boolean) => page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await hide(true);
  await page.waitForTimeout(150);
  const a = await frames();
  await page.waitForTimeout(500);
  expect(await frames()).toBe(a);
  await hide(false);
  await expect.poll(frames).toBeGreaterThan(a);
});
