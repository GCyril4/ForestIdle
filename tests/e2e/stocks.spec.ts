import type { Page } from '@playwright/test';
import type { BuildingId } from '../../src/render/world';
import { expect, open, press, rich, started, test, treePoint } from './jeu';

/** Le milieu de la partie visible d'un bâtiment, là où rien ne le recouvre. */
const buildingPoint = (page: Page, id: BuildingId) => page.evaluate((wanted) => {
  const { world } = window.clairbois, { width, height } = world.stage, free: { x: number; y: number }[] = [];
  for (let y = 60; y < height; y += 8) for (let x = 8; x < width; x += 8) {
    if (world.buildingAt(x, y) === wanted && !world.pick(x, y) && document.elementFromPoint(x, y)?.id === 'scene') free.push({ x, y });
  }
  return free[Math.floor(free.length / 2)] ?? null;
}, id);
type Line = { speed: number; stage: number; tracks: { entering: unknown[] }[]; bench: { state: string }; piles: Record<'bois' | 'planches', { shown: number }> };
const line = (page: Page) => page.evaluate(() => {
  const l = (window.clairbois.world as unknown as { line: Line }).line;
  return { speed: l.speed, stage: l.stage, tracks: l.tracks.map((t) => t.entering.length), bench: l.bench.state, bois: l.piles.bois.shown, planches: l.piles.planches.shown };
});
const setMill = (page: Page, level: number, trucks = 9) => page.evaluate(([n, t]) => {
  const { game, world } = window.clairbois;
  Object.assign(game.state.producers, { scierie: n, camion: t });
  game.invalidate();
  Object.assign(game.state, { wood: game.rates.woodCap / 2, planks: 0 });
  world.resync(false);
}, [level, trucks]);

test('les bulles montrent les stocks, et un stock plein bloque puis se débloque', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { const { game } = window.clairbois; game.state.tutorial = 99; game.state.wood = game.rates.woodCap; });
  const wood = page.locator('#stock-bois'), planks = page.locator('#stock-planches'), saw = page.locator('#saw');
  await expect(wood).toHaveClass(/full/);
  await expect(wood).toContainText('50 / 50');
  await expect(planks).toContainText('0 / 50');

  // Couper ne remplit plus rien, mais l'arbre est bien touché.
  const p = (await treePoint(page))!;
  await press(page, p.x, p.y);
  await expect(page.locator('.floaters .plein').first()).toHaveText('Stock plein');
  expect(await page.evaluate(() => { const s = window.clairbois.game.state; return { wood: s.wood, taps: s.stats.taps }; })).toEqual({ wood: 50, taps: 1 });

  await saw.click();
  await expect(wood).not.toHaveClass(/full/);
  expect(await page.evaluate(() => window.clairbois.game.state.planks)).toBeGreaterThan(0);

  // Dépôt plein : impossible de scier tant qu'on n'a pas vendu.
  await page.evaluate(() => { const { game } = window.clairbois; game.state.wood = 40; game.state.planks = game.rates.plankCap; });
  await expect(saw).toContainText('Dépôt plein');
  await expect(planks).toHaveClass(/full/);
  await saw.click();
  expect(await page.evaluate(() => window.clairbois.game.state.wood)).toBe(40);
  await page.locator('#sell').click();
  await saw.click();
  expect(await page.evaluate(() => window.clairbois.game.state.wood)).toBeLessThan(40);
});

test('la bulle d\'un stock mène à la scierie, dont chaque niveau agrandit les stocks', async ({ page }) => {
  await open(page);
  await rich(page);
  await page.locator('#stock-bois').click();
  const info = page.locator('#info'), row = page.locator('.row[data-id="scierie"]');
  await expect(info).toContainText(/Bois : .+ \/ .+/);
  await expect(info).toContainText('Améliorer la scierie agrandit les deux stocks');
  await info.click();
  await expect(info).toBeHidden();
  await expect(row).toBeInViewport({ ratio: 0.9 });
  await expect(row).toContainText('Niv. 6');
  const caps = () => page.evaluate(() => { const r = window.clairbois.game.rates; return [r.woodCap, r.plankCap, r.saw]; });
  const before = await caps();
  await row.locator('.buy').click();
  await expect(row).toContainText('Niv. 7');
  (await caps()).forEach((v, i) => expect(v).toBeGreaterThan(before[i]!));
});

test('toucher la scierie ou un atelier affiche sa fiche', async ({ page }) => {
  await open(page);
  await rich(page);
  await page.evaluate(() => { const { game, world } = window.clairbois; game.state.workshops.palettes = 2; game.invalidate(); world.resync(false); });
  const info = page.locator('#info');
  for (const [id, title] of [['scierie', 'Scierie niveau'], ['palettes', 'Atelier de palettes niveau']] as const) {
    // En paysage, la fiche précédente peut recouvrir le bâtiment suivant.
    await page.evaluate(() => window.clairbois.app.signs.hide());
    const p = await buildingPoint(page, id);
    expect(p, id).not.toBeNull();
    await press(page, p!.x, p!.y);
    await expect(info).toContainText(title);
    // Le même toucher ne doit pas valider le bouton de la fiche.
    await page.waitForTimeout(400);
    await expect(info).toBeVisible();
  }
  await expect(info).toContainText('pièces/s');
  // Toucher ailleurs referme la fiche.
  const tree = (await treePoint(page))!;
  await press(page, tree.x, tree.y);
  await expect(info).toBeHidden();
});

test('la scierie change d\'allure aux niveaux 1, 10, 25, 50 et 100', async ({ page }) => {
  await open(page);
  await rich(page);
  await page.evaluate(() => { const { game } = window.clairbois; game.state.coins = 1e18; game.state.goal = 28; });
  const keys = () => page.evaluate(() => [...(window.clairbois.world as unknown as { village: { items: Map<string, unknown> } }).village.items.keys()]);
  let stage = 1;
  for (const [level, name] of [[10, 'Scie battante'], [25, 'Scierie à tapis'], [50, 'Grande scierie'], [100, 'Deuxième scierie']] as const) {
    await setMill(page, level - 1);
    expect((await line(page)).stage).toBe(stage++);
    await page.evaluate(() => window.clairbois.game.buyProducer('scierie', 1));
    await expect(page.locator('.toast', { hasText: name })).toBeVisible();
    await expect.poll(async () => (await line(page)).stage).toBe(stage);
  }
  expect(await keys()).toEqual(expect.arrayContaining(['scierie', 'scierie2', 'machine', 'machine1']));
  // La seconde ligne travaille vraiment.
  await expect.poll(async () => (await line(page)).tracks[1]).toBeGreaterThan(0);
});

test('la chaîne de la scène suit la partie : elle tourne, se bloque et repart', async ({ page }) => {
  await open(page);
  await rich(page);
  // Scie à bras : une bûche à la fois.
  await expect.poll(async () => (await line(page)).bench).toBe('scie');
  await setMill(page, 30);
  await expect.poll(async () => (await line(page)).speed).toBeGreaterThan(0.25);
  await expect.poll(async () => (await line(page)).tracks[0]).toBeGreaterThan(0);
  // Sans camion et dépôt plein, le tapis s'arrête et le tas de planches est complet.
  await setMill(page, 30, 0);
  await page.evaluate(() => { const { game } = window.clairbois; game.state.planks = game.rates.plankCap; });
  await expect.poll(async () => (await line(page)).speed).toBeLessThan(0.03);
  const full = (await line(page)).planches;
  await setMill(page, 30);
  await expect.poll(async () => (await line(page)).speed).toBeGreaterThan(0.25);
  expect((await line(page)).planches).toBeLessThan(full);
  // Une scierie plus rapide que la coupe : le stock reste vide, mais les bûches passent toujours sur le tapis.
  await setMill(page, 80, 80);
  await page.evaluate(() => { window.clairbois.game.state.wood = 0; });
  await expect(page.locator('#saw')).toContainText('Tout est scié');
  await page.waitForTimeout(4000);
  const passing = await line(page);
  expect(passing.speed).toBeGreaterThan(0.2);
  expect(passing.tracks[0]).toBeGreaterThan(0);
  expect(passing.bois).toBeGreaterThan(0);
  // Une scène reposante : même en fin de partie, le tapis reste lent.
  expect(passing.speed).toBeLessThan(0.5);
});

test('ouvrir un atelier l\'installe dans la clairière et rapporte des pièces', async ({ page }) => {
  await open(page);
  await rich(page);
  if (await page.locator('[data-tab="equipe"]').isVisible() && !(await page.locator('.sheet').isVisible())) await page.locator('[data-tab="equipe"]').click();
  else if (!(await page.locator('[data-tab="equipe"]').getAttribute('class'))!.includes('on')) await page.locator('[data-tab="equipe"]').click();
  const row = page.locator('.row[data-id="ecorce"]');
  await expect(page.locator('.locked-list')).toContainText('Atelier de palettes');
  const income = () => page.evaluate(() => window.clairbois.game.workshopIncome('ecorce'));
  expect(await income()).toBe(0);
  await row.scrollIntoViewIfNeeded();
  await row.locator('.buy').click();
  await expect(row).toContainText('1/10');
  await expect(page.locator('.toast', { hasText: 'Nouveau : broyeur d\'écorce' })).toBeVisible();
  await expect.poll(income).toBeGreaterThan(0);
  await page.evaluate(() => window.clairbois.save());
  await page.reload();
  await started(page);
  expect(await page.evaluate(() => window.clairbois.game.state.workshops.ecorce)).toBe(1);
  expect(await page.evaluate(() => window.clairbois.world.positionOf('ecorce'))).not.toBeNull();
});
