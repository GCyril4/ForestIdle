import { chopUntil, expect, open, press, rich, started, test } from './jeu';

// Contrôle court dans les autres moteurs : WebKit (celui de Safari) et Firefox.
test('le jeu tourne, se sauvegarde et propose la bonne installation', async ({ page, browserName }) => {
  await open(page);
  await chopUntil(page, () => window.clairbois.game.state.stats.treesFelled >= 1);
  await page.locator('#saw').click();
  await page.locator('#sell').click();
  await page.evaluate(() => window.clairbois.save());
  await page.reload();
  await started(page);
  expect(await page.evaluate(() => window.clairbois.game.state.stats.coinsAllTime)).toBeGreaterThan(0);
  if (browserName === 'webkit') {
    await page.locator('#install').click();
    await expect(page.locator('dialog')).toContainText("Sur l'écran d'accueil");
  } else await expect(page.locator('#install')).toBeHidden();
});

test('toucher la scierie ouvre sa fiche, sans valider son bouton au passage', async ({ page }) => {
  await open(page);
  await rich(page);
  const p = await page.evaluate(() => {
    const { world } = window.clairbois, { width, height } = world.stage, free: { x: number; y: number }[] = [];
    for (let y = 60; y < height; y += 8) for (let x = 8; x < width; x += 8) if (world.buildingAt(x, y) === 'scierie' && !world.pick(x, y) && document.elementFromPoint(x, y)?.id === 'scene') free.push({ x, y });
    return free[Math.floor(free.length / 2)]!;
  });
  await press(page, p.x, p.y);
  await expect(page.locator('#info')).toContainText('Scierie niveau');
  await page.waitForTimeout(500);
  await expect(page.locator('#info')).toBeVisible();
});
