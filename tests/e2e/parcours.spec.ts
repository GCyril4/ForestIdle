import { chopUntil, expect, open, press, rich, started, test, treePoint } from './jeu';

test('le tutoriel mène au premier achat puis au premier apprenti, et la partie survit au rechargement', async ({ page }) => {
  await open(page);
  const bubble = page.locator('.bubble p');
  await expect(bubble).toHaveText('Touchez cet arbre pour le couper.');
  const start = Date.now();
  await chopUntil(page, () => window.clairbois.game.state.stats.treesFelled >= 1);
  await expect(bubble).toHaveText(/Sciez votre bois/);
  await page.locator('#saw').click();
  await expect(bubble).toHaveText(/Vendez/);
  await page.locator('#sell').click();
  await expect(bubble).toHaveText(/hache/);
  await page.locator('#goal').click();

  // Boucle à la main jusqu'à la première hache.
  for (let i = 0; i < 12 && !(await page.evaluate(() => window.clairbois.game.state.coins >= 30)); i++) {
    await chopUntil(page, () => window.clairbois.game.state.wood >= 12);
    await page.locator('#saw').click();
    await page.locator('#sell').click();
    if (await page.locator('#goal.done').isVisible()) await page.locator('#goal').click();
  }
  await page.locator('[data-tab="outils"]').click();
  await page.locator('.featured .buy').click();
  await expect.poll(() => page.evaluate(() => window.clairbois.game.state.axe)).toBe(1);
  expect((Date.now() - start) / 1000).toBeLessThan(30);

  await page.evaluate(() => { window.clairbois.game.state.coins += 60; });
  await page.locator('[data-tab="equipe"]').click();
  await page.locator('[data-id="apprenti"] .buy').click();
  await expect(bubble).toHaveText(/La forêt est à vous/);

  const before = await page.evaluate(() => { window.clairbois.save(); const s = window.clairbois.game.state; return { wood: s.stats.woodAllTime, axe: s.axe, n: s.producers.apprenti }; });
  await page.reload();
  await started(page);
  const after = await page.evaluate(() => { const s = window.clairbois.game.state; return { wood: s.stats.woodAllTime, axe: s.axe, n: s.producers.apprenti }; });
  expect(after.axe).toBe(before.axe);
  expect(after.n).toBe(before.n);
  expect(after.wood).toBeGreaterThanOrEqual(before.wood);
});

test('un arbre tombe, sa pousse repousse, et l\'arroser accélère', async ({ page }) => {
  await open(page);
  const p = (await treePoint(page))!;
  const state = () => page.evaluate(() => { const { trees, stats } = window.clairbois.game.state; return { growth: Math.min(...trees.clairiere.map((t) => t.growth)), felled: stats.treesFelled, tended: stats.treesTended }; });
  for (let i = 0; i < 8 && !(await state()).felled; i++) await press(page, p.x, p.y);
  const young = await state();
  expect(young.felled).toBe(1);
  expect(young.growth).toBeLessThan(0.5);
  // Seul arbre touché ici : le toucher encore arrose sa pousse.
  await press(page, p.x, p.y + 10);
  const watered = await state();
  expect(watered.tended + watered.felled).toBeGreaterThanOrEqual(1);
  await expect.poll(async () => (await state()).growth, { timeout: 25_000 }).toBe(1);
});

test('acheter, ouvrir une zone et suivre la caméra', async ({ page }) => {
  await open(page);
  await rich(page);
  await page.evaluate(() => { window.clairbois.game.state.coins = 1e8; });
  await page.locator('[data-tab="foret"]').click();
  await page.locator('[data-id="chenaie"] .buy').click();
  await expect(page.locator('[data-zone="chenaie"]')).toBeVisible();
  await expect(page.locator('[data-zone="chenaie"]')).toHaveClass(/on/);
  await expect(page.locator('.toast', { hasText: 'La chênaie est ouverte' })).toBeVisible();
  const before = await page.evaluate(() => window.clairbois.game.state.stats.taps);
  await page.waitForTimeout(1200);
  const p = (await treePoint(page))!;
  await press(page, p.x, p.y);
  expect(await page.evaluate(() => window.clairbois.game.state.stats.taps)).toBe(before + 1);
});

test('attraper un bonus', async ({ page }) => {
  await open(page);
  await rich(page);
  for (const id of ['ecureuil', 'champignon', 'montgolfiere'] as const) {
    await page.evaluate((b) => window.clairbois.game.spawnBonus(b), id);
    const button = page.locator('#bonus');
    await expect(button).toBeVisible();
    const box = (await button.boundingBox())!;
    await press(page, box.x + box.width / 2, box.y + box.height / 2);
    await expect(button).toBeHidden();
  }
  expect(await page.evaluate(() => window.clairbois.game.state.stats.bonuses)).toBe(3);
  await expect(page.locator('.boost.frenzy')).toBeVisible();
  await expect(page.locator('.boost', { hasText: 'Équipe' })).toBeVisible();
});

test('replanter une nouvelle forêt donne un bonus permanent', async ({ page }) => {
  await open(page);
  await rich(page);
  await page.evaluate(() => { const { game } = window.clairbois; game.state.run.coins = 9e11; game.invalidate(); });
  await page.locator('[data-tab="foret"]').click();
  await page.getByRole('button', { name: 'Planter une nouvelle forêt' }).click();
  await page.getByRole('button', { name: 'Replanter' }).click();
  await expect.poll(() => page.evaluate(() => window.clairbois.game.state.stats.prestiges)).toBe(1);
  const s = await page.evaluate(() => { const g = window.clairbois.game.state; return { seeds: g.seeds, zones: g.zones, n: g.producers.apprenti, axe: g.axe }; });
  expect(s.seeds).toBeGreaterThanOrEqual(10);
  expect(s).toMatchObject({ zones: ['clairiere'], n: 0, axe: 0 });
  await expect(page.getByText('Héritage')).toBeVisible({ timeout: 6000 });
  await page.locator('[data-id] .buy.ready').last().click();
  expect(await page.evaluate(() => Object.values(window.clairbois.game.state.perks).reduce((a, b) => a + b, 0))).toBe(1);
});
