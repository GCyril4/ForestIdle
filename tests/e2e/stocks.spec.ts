import { expect, open, press, rich, test, treePoint } from './jeu';

test('les jauges montrent les stocks, et un stock plein bloque puis se débloque', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { const { game } = window.clairbois; game.state.tutorial = 99; game.state.wood = game.rates.woodCap; });
  const wood = page.locator('#stock-bois'), planks = page.locator('#stock-planches');
  const compact = !(await wood.isVisible());
  const saw = page.locator('#saw');
  await expect(compact ? saw : wood).toHaveClass(/full/);
  await expect(compact ? saw.locator('.mini') : wood).toContainText('50 / 50');

  // Couper ne remplit plus rien, mais l'arbre est bien touché.
  const p = (await treePoint(page))!;
  await press(page, p.x, p.y);
  await expect(page.locator('.floaters .plein').first()).toHaveText('Stock plein');
  expect(await page.evaluate(() => { const s = window.clairbois.game.state; return { wood: s.wood, taps: s.stats.taps }; })).toEqual({ wood: 50, taps: 1 });

  await saw.click();
  await expect(compact ? saw : wood).not.toHaveClass(/full/);
  expect(await page.evaluate(() => window.clairbois.game.state.planks)).toBeGreaterThan(0);

  // Dépôt plein : impossible de scier tant qu'on n'a pas vendu.
  await page.evaluate(() => { const { game } = window.clairbois; game.state.wood = 40; game.state.planks = game.rates.plankCap; });
  await expect(saw).toContainText(compact ? '40 / 50' : 'Dépôt plein');
  await saw.click();
  expect(await page.evaluate(() => window.clairbois.game.state.wood)).toBe(40);
  if (!compact) await expect(planks).toContainText('Plein');
  await page.locator('#sell').click();
  await saw.click();
  expect(await page.evaluate(() => window.clairbois.game.state.wood)).toBeLessThan(40);
});

test('toucher une jauge mène à l\'agrandissement du stock', async ({ page }) => {
  await open(page);
  await rich(page);
  const gauge = page.locator('#stock-bois');
  const row = page.locator('[data-id="stock-bois"]');
  // En paysage sur téléphone, la jauge est dans le bouton : on passe par le panneau, toujours ouvert.
  if (await gauge.isVisible()) await gauge.click();
  else await row.scrollIntoViewIfNeeded();
  await expect(row).toBeInViewport({ ratio: 0.9 });
  const before = await page.evaluate(() => window.clairbois.game.rates.woodCap);
  await row.locator('.buy').click();
  await expect(row).toContainText('Niv. 1');
  expect(await page.evaluate(() => window.clairbois.game.rates.woodCap)).toBeGreaterThan(before * 1.4);
});

test('la chaîne de la scène suit la partie : elle tourne, se bloque et repart', async ({ page }) => {
  await open(page);
  await rich(page);
  type Line = { speed: number; entering: unknown[]; piles: Record<'bois' | 'planches', { shown: number }> };
  const line = () => page.evaluate(() => { const l = (window.clairbois.world as unknown as { line: Line }).line; return { speed: l.speed, logs: l.entering.length, bois: l.piles.bois.shown, planches: l.piles.planches.shown }; });
  await expect.poll(async () => (await line()).speed).toBeGreaterThan(0.3);
  await expect.poll(async () => (await line()).logs).toBeGreaterThan(0);
  // Sans camion et dépôt plein, le tapis s'arrête et le tas de planches est complet.
  await page.evaluate(() => { const { game, world } = window.clairbois; game.state.producers.camion = 0; game.invalidate(); game.state.planks = game.rates.plankCap; world.resync(false); });
  await expect.poll(async () => (await line()).speed).toBeLessThan(0.03);
  const full = (await line()).planches;
  await page.evaluate(() => { const { game, world } = window.clairbois; game.state.producers.camion = 9; game.invalidate(); game.state.planks = 0; world.resync(false); });
  await expect.poll(async () => (await line()).speed).toBeGreaterThan(0.3);
  expect((await line()).planches).toBeLessThan(full);
  // Une scierie plus rapide que la coupe : le stock reste vide, mais les bûches passent toujours sur le tapis.
  await page.evaluate(() => { const { game, world } = window.clairbois; Object.assign(game.state.producers, { scierie: 80, camion: 80 }); game.invalidate(); game.state.wood = 0; world.resync(false); });
  await expect(page.locator('#saw')).toContainText((await page.locator('#stock-bois').isVisible()) ? 'Tout est scié' : '0 / ');
  await page.waitForTimeout(4000);
  const passing = await line();
  expect(passing.speed).toBeGreaterThan(0.3);
  expect(passing.logs).toBeGreaterThan(0);
  expect(passing.bois).toBeGreaterThan(0);
});
