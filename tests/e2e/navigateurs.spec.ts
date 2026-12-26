import { chopUntil, expect, open, started, test } from './jeu';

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
