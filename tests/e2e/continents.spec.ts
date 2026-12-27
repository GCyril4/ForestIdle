import { expect, open, openTab, rich, snowy, started, test } from './jeu';

test('la première partie commence par la carte du monde', async ({ page }) => {
  await page.goto('#test');
  await started(page);
  const map = page.locator('.map'), go = page.locator('#map-go');
  await expect(map).toContainText('Où planter votre forêt');
  await expect(page.locator('.isle')).toHaveCount(4);
  // Impossible de passer à côté : Échap ne ferme pas ce premier choix, et les autres continents attendent.
  await page.keyboard.press('Escape');
  await expect(map).toBeVisible();
  await page.locator('[data-isle="enneige"]').click();
  await expect(go).toHaveAttribute('aria-disabled', 'true');
  await go.click({ force: true });
  await expect(map).toBeVisible();
  await page.locator('[data-isle="tempere"]').click();
  await go.click();
  await expect(map).toBeHidden();
  await expect(page.locator('.bubble')).toBeVisible();
  await page.reload();
  await started(page);
  await expect(map).toBeHidden();
});

test('ouvrir les terres enneigées, y jouer à la main, puis rentrer', async ({ page }) => {
  await open(page);
  await rich(page);
  await page.evaluate(() => { window.clairbois.game.state.coins = 2.1e12; });
  await expect(page.locator('#map')).toHaveClass(/news/);
  await page.locator('#map').click();
  await page.locator('[data-isle="enneige"]').click();
  await expect(page.locator('#map-go')).toContainText('Ouvrir');
  await page.locator('#map-go').click();
  await page.waitForFunction(() => window.clairbois.game.state.continent === 'enneige');
  await expect(page.locator('html')).toHaveAttribute('data-land', 'enneige');
  // La caisse d'ici part de zéro. Celle d'avant reste là-bas, entrée déduite.
  const boxes = () => page.evaluate(() => { const { game } = window.clairbois; return [game.boxOf('tempere')!, game.boxOf('enneige')!]; });
  const [there, here] = await boxes();
  expect(here).toBe(0);
  expect(there).toBeGreaterThan(9e10);
  expect(there).toBeLessThan(1.2e11);
  // Le bois gelé passe par le séchoir : scier, sécher, livrer.
  await expect(page.locator('.veil')).toBeHidden();
  await page.evaluate(() => { window.clairbois.game.state.wood = 40; });
  for (const id of ['scierie', 'etuve', 'camion'] as const) {
    await page.waitForFunction((x) => window.clairbois.game.canWork(x), id);
    await page.locator(`#work-${id}`).click();
  }
  await page.waitForFunction(() => window.clairbois.game.state.coins > 0);
  await page.evaluate(() => window.clairbois.save());
  await page.reload();
  await started(page);
  expect(await page.evaluate(() => window.clairbois.game.state.continent)).toBe('enneige');
  const after = await boxes();
  expect(after[1]).toBeGreaterThan(0);
  // Le continent quitté a continué au ralenti.
  expect(after[0]).toBeGreaterThan(there!);
  await page.locator('#map').click();
  await page.locator('[data-isle="tempere"]').click();
  await expect(page.locator('.isle-box')).toContainText('au ralenti');
  await page.locator('#map-go').click();
  await page.waitForFunction(() => window.clairbois.game.state.continent === 'tempere');
  await expect(page.locator('html')).toHaveAttribute('data-land', 'tempere');
  await expect(page.locator('#work-etuve')).toBeHidden();
});

test('voyager plusieurs fois ne laisse rien en mémoire', async ({ page }) => {
  await open(page);
  await snowy(page);
  const memory = async (id: 'tempere' | 'enneige') => {
    await page.evaluate((x) => { window.clairbois.game.travel(x); }, id);
    await page.waitForTimeout(500);
    return page.evaluate(() => window.clairbois.world.stage.renderer.info.memory.geometries);
  };
  // Les premières visites gardent en réserve les modèles et les vignettes, une fois pour toutes.
  for (let i = 0; i < 2; i++) await memory('tempere').then(() => memory('enneige'));
  const first = await memory('enneige');
  for (let i = 0; i < 3; i++) await memory('tempere').then(() => memory('enneige'));
  expect(await memory('enneige')).toBeLessThanOrEqual(first + 2);
});

test('une commande se choisit, se remplit et se livre', async ({ page }) => {
  await open(page);
  await openTab(page, 'commandes');
  await expect(page.locator('.sheet')).toContainText('deux camions');
  await rich(page);
  await page.evaluate(() => { const { game } = window.clairbois; for (let i = 0; i < 40; i++) game.tick(1); });
  await expect(page.locator('.row.order')).toHaveCount(3);
  await page.locator('[data-order="0"]').click();
  await expect(page.locator('.order-now')).toBeVisible();
  await expect(page.locator('#order-pay')).toHaveAttribute('aria-disabled', 'true');
  await page.evaluate(() => { const { game } = window.clairbois; for (let i = 0; i < 400 && game.state.orders.active!.done < game.state.orders.active!.amount; i++) game.tick(1); });
  await expect(page.locator('#order-pay')).toHaveClass(/ready/);
  await page.locator('#order-pay').click();
  expect(await page.evaluate(() => window.clairbois.game.state.made.orders)).toBe(1);
  await expect(page.locator('.order-now')).toBeHidden();
});

test('un contremaître s\'embauche, puis double son étape au signal', async ({ page }) => {
  await open(page);
  await rich(page);
  await expect(page.locator('#rush')).toBeHidden();
  await page.evaluate(() => { const { state } = window.clairbois.game; state.coins = state.run.coins = 1e9; });
  await openTab(page, 'equipe');
  const row = page.locator('[data-id="chef-bois"]');
  await row.getByRole('button').click();
  await expect(row).toContainText('Accélérer');
  const before = await page.evaluate(() => window.clairbois.game.rates.wood);
  await page.keyboard.press('Escape');
  await page.locator('#rush').click();
  await expect(page.locator('#rush')).toHaveClass(/busy/);
  expect(await page.evaluate(() => window.clairbois.game.rates.wood) / before).toBeCloseTo(2, 1);
});

test('le conseil ouvre la bonne ligne et l\'explique', async ({ page }) => {
  await open(page);
  await rich(page);
  await page.locator('#advice').click();
  await expect(page.locator('.row.advised')).toBeVisible();
  await expect(page.locator('.toast', { hasText: 'remboursé en' })).toBeVisible();
  await expect(page.locator('.row.advised')).toBeInViewport();
});
