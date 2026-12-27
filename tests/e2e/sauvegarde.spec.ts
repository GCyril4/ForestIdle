import { expect, open, rich, settle, started, test } from './jeu';

const KEY = 'clairbois.save';

test('le retour après 10 h montre des gains plafonnés à 8 h', async ({ page }) => {
  await open(page);
  await rich(page);
  await page.evaluate(() => window.clairbois.save());
  // Une page neuve relit la sauvegarde, vieillie de 10 heures.
  const old = await page.evaluate((k) => { const raw = localStorage.getItem(k)!; const s = JSON.parse(raw); s.savedAt -= 36_000_000; return JSON.stringify(s); }, KEY);
  await page.addInitScript(([k, v]) => { if (!sessionStorage.getItem('fait')) { sessionStorage.setItem('fait', '1'); localStorage.setItem(k!, v!); } }, [KEY, old]);
  await page.reload();
  await started(page);
  const d = page.locator('dialog.welcome');
  await expect(d).toContainText('Bon retour');
  await expect(d).toContainText('10 h');
  await expect(d).toContainText('au plus 8 h');
  await expect(d.locator('.gains li').first()).toContainText('Pièces');
  await d.getByRole('button', { name: 'Récolter' }).click();
  await expect(d).toBeHidden();
  // Pas de deuxième récolte au rechargement suivant.
  await page.reload();
  await started(page);
  await expect(page.locator('dialog.welcome')).toHaveCount(0);
});

test('exporter, tout effacer, puis réimporter', async ({ page }) => {
  await open(page);
  await rich(page);
  await page.locator('#settings').click();
  await page.getByRole('button', { name: 'Exporter' }).click();
  const code = await page.locator('#export-code').inputValue();
  expect(code).toMatch(/^CLAIRBOIS\./);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Fichier' }).click();
  expect((await download).suggestedFilename()).toMatch(/^clairbois-.*\.txt$/);
  await page.getByRole('button', { name: 'Fermer' }).last().click();

  await page.locator('#settings').click();
  await page.getByRole('button', { name: 'Tout effacer' }).click();
  await page.getByRole('button', { name: 'Tout effacer' }).click();
  await expect.poll(() => page.evaluate(() => window.clairbois.game.state.producers.apprenti)).toBe(0);
  // Une partie neuve recommence par le choix du premier continent.
  await settle(page);

  await page.locator('#settings').click();
  await page.getByRole('button', { name: 'Importer' }).click();
  await page.locator('#import-code').fill('n\'importe quoi');
  await page.getByRole('button', { name: 'Importer' }).click();
  await expect(page.locator('dialog')).toContainText('pas une sauvegarde');
  await page.locator('#import-code').fill(code);
  await page.getByRole('button', { name: 'Importer' }).click();
  await expect.poll(() => page.evaluate(() => window.clairbois.game.state.producers.apprenti)).toBe(12);
  await page.reload();
  await started(page);
  expect(await page.evaluate(() => window.clairbois.game.state.producers.apprenti)).toBe(12);
});

test('une partie de la version précédente continue, stocks remboursés', async ({ page }) => {
  await open(page);
  await rich(page);
  await page.evaluate(() => window.clairbois.save());
  // Format 3 : les agrandissements de stock s'achetaient à part et les ateliers n'existaient pas.
  const old = await page.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)!); delete s.workshops; delete s.operators; return JSON.stringify({ ...s, version: 3, storage: { bois: 2, planches: 1 } }); }, KEY);
  await page.addInitScript(([k, v]) => { if (!sessionStorage.getItem('fait')) { sessionStorage.setItem('fait', '1'); localStorage.setItem(k!, v!); } }, [KEY, old]);
  await page.reload();
  await started(page);
  const s = await page.evaluate(() => { const { state } = window.clairbois.game; return { coins: state.coins, scierie: state.producers.scierie, workshops: Object.values(state.workshops), operators: { ...state.operators }, continent: state.continent, settled: state.settled }; });
  // Une scierie et des camions déjà automatiques le restent.
  expect(s.operators).toMatchObject({ scierie: true, camion: true });
  // Une partie d'avant la carte devient le continent tempéré, sans rien demander.
  expect([s.continent, s.settled]).toEqual(['tempere', true]);
  expect(s.coins).toBeGreaterThanOrEqual(50_000 + 90 + 225 + 110);
  expect(s.scierie).toBe(6);
  expect(s.workshops).toEqual([0, 0, 0, 0, 0, 0]);
  await expect(page.locator('#stock-bois')).toBeVisible();
});

test('une sauvegarde abîmée est remplacée par la précédente', async ({ page }) => {
  await open(page);
  await rich(page);
  await page.evaluate(() => { for (let i = 0; i < 31; i++) window.clairbois.save(); });
  await page.addInitScript((k) => { if (!sessionStorage.getItem('fait')) { sessionStorage.setItem('fait', '1'); localStorage.setItem(k, '{"version":2,"coins":'); } }, KEY);
  await page.reload();
  await started(page);
  await expect(page.locator('.toast', { hasText: 'Sauvegarde récupérée' })).toBeVisible();
  expect(await page.evaluate(() => window.clairbois.game.state.producers.apprenti)).toBe(12);
});

test('deux onglets ne s\'écrasent pas', async ({ page, context }) => {
  await open(page);
  await rich(page);
  await page.evaluate(() => window.clairbois.save());
  const other = await context.newPage();
  await open(other);
  await expect(page.locator('dialog')).toContainText('Partie ouverte ailleurs');
  await other.evaluate(() => { window.clairbois.game.state.producers.apprenti = 20; window.clairbois.game.invalidate(); window.clairbois.save(); });
  await page.bringToFront();
  await page.getByRole('button', { name: 'Reprendre ici' }).click();
  await expect.poll(() => page.evaluate(() => window.clairbois.game.state.producers.apprenti)).toBe(20);
  await expect(other.locator('dialog')).toContainText('Partie ouverte ailleurs');
});
