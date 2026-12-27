import { chopUntil, expect, handRound, open, openTab, press, rich, started, test, treePoint } from './jeu';

test('le tutoriel mène des premiers gestes à une chaîne automatique, et la partie survit au rechargement', async ({ page }) => {
  await open(page);
  const bubble = page.locator('.bubble p'), state = <T>(read: () => T) => page.evaluate(read);
  // Plus aucun bouton Scier ou Vendre : les gestes se font sur les postes.
  await expect(page.getByRole('button', { name: /^(Scier|Vendre)$/ })).toHaveCount(0);
  await expect(bubble).toHaveText('Touchez cet arbre pour le couper.');
  const start = Date.now();
  await chopUntil(page, () => window.clairbois.game.state.stats.treesFelled >= 1);
  await expect(bubble).toHaveText(/récompense/);
  await page.locator('#goal').click();
  await expect(bubble).toHaveText(/Embauchez un apprenti/);
  await openTab(page, 'equipe');
  await page.locator('[data-id="apprenti"] .buy').click();
  expect((Date.now() - start) / 1000).toBeLessThan(30);
  if (await page.locator('#close-sheet').isVisible()) await page.locator('#close-sheet').click();

  // Première passe à la main : le poste montre son avancement, puis le camion part.
  await expect(bubble).toHaveText(/Touchez la scie/);
  await expect(page.locator('#hire-scierie')).toBeHidden();
  await page.locator('#work-scierie').click();
  await expect(page.locator('#work-scierie')).toHaveClass(/busy/);
  await expect(bubble).toHaveText(/touchez le camion/, { timeout: 8000 });
  expect(await state(() => window.clairbois.game.state.coins)).toBe(0);
  await page.locator('#work-camion').click();
  expect(await state(() => window.clairbois.game.state.coins)).toBeGreaterThan(0);
  await expect(bubble).toHaveText(/un opérateur prendra la scie/);

  // Un opérateur par poste : la scie d'abord, le quai ensuite.
  await expect(page.locator('#hire-scierie')).toBeVisible();
  await expect(page.locator('#hire-camion')).toBeHidden();
  await page.evaluate(() => { window.clairbois.game.state.coins += 200; });
  await expect(bubble).toHaveText(/Affectez un opérateur à la scierie/);
  await page.locator('#hire-scierie').click();
  await expect(page.locator('#work-scierie')).toBeHidden();
  await expect(page.locator('#tag-scierie')).toContainText('Niv. 1');
  await page.evaluate(() => { window.clairbois.game.state.coins += 500; });
  await page.locator('#hire-camion').click();
  await expect(page.locator('#tag-camion')).toContainText('1 camion');
  await expect(bubble).toHaveText(/tourne toute seule/);
  // Sans plus rien toucher, les pièces rentrent.
  const coins = await state(() => window.clairbois.game.state.stats.coinsAllTime);
  await expect.poll(() => state(() => window.clairbois.game.state.stats.coinsAllTime), { timeout: 15_000 }).toBeGreaterThan(coins);

  const read = () => page.evaluate(() => { const s = window.clairbois.game.state; return { wood: s.stats.woodAllTime, n: s.producers.apprenti, operators: { ...s.operators } }; });
  await page.evaluate(() => window.clairbois.save());
  const before = await read();
  await page.reload();
  await started(page);
  const after = await read();
  expect(after).toMatchObject({ n: before.n, operators: { scierie: true, camion: true } });
  expect(after.wood).toBeGreaterThanOrEqual(before.wood);
});

test('sans opérateur, chaque poste attend un geste et dit ce qui lui manque', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { window.clairbois.game.state.tutorial = 99; });
  await page.locator('#work-scierie').click();
  await expect(page.locator('.floaters .plein', { hasText: 'Pas de bois' })).toBeAttached();
  await page.locator('#work-camion').click();
  await expect(page.locator('.floaters .plein', { hasText: 'Pas de planches' })).toBeAttached();
  await handRound(page, 6);
  await expect(page.locator('#work-camion')).toHaveClass(/busy/);
  // Rien ne tourne tout seul : le bois coupé reste au parc.
  await page.waitForFunction(() => window.clairbois.game.progress('camion') === null, undefined, { timeout: 15_000 });
  await chopUntil(page, () => window.clairbois.game.state.wood >= 5);
  const wood = await page.evaluate(() => window.clairbois.game.state.wood);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.clairbois.game.state.wood)).toBe(wood);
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
