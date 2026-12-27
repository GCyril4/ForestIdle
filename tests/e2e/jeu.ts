import { expect, test as base, type Page } from '@playwright/test';
import type { Game } from '../../src/core/game';
import type { Pwa } from '../../src/pwa/pwa';
import type { App } from '../../src/ui/app';

export interface Hook { game: Game; app: App; world: App['world']; pwa: Pwa; save: () => void }
declare global { interface Window { clairbois: Hook } }

/** Ouvre le jeu, attend qu'il tourne et s'installe sur le premier continent. */
export async function open(page: Page, url = '#test'): Promise<void> {
  await page.goto(url);
  await started(page);
  await settle(page);
}
/** Première partie : la carte du monde s'ouvre avant tout. */
export async function settle(page: Page): Promise<void> {
  if (await page.evaluate(() => window.clairbois.game.state.settled)) return;
  await page.locator('#map-go').click();
  await expect(page.locator('.map')).toBeHidden();
}
export async function started(page: Page): Promise<void> {
  await page.waitForFunction(() => window.clairbois && document.documentElement.classList.contains('ready'));
  await expect(page.locator('#splash')).toBeHidden();
}

/** Toucher ou clic, selon l'appareil simulé. */
export async function press(page: Page, x: number, y: number): Promise<void> {
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

/** Position à l'écran d'un arbre adulte de la zone affichée, là où rien ne le recouvre. */
export function treePoint(page: Page): Promise<{ x: number; y: number } | null> {
  return page.evaluate(() => {
    const { game, world } = window.clairbois, zone = game.state.zone;
    for (let i = 0; i < game.state.trees[zone].length; i++) {
      if (game.state.trees[zone][i]!.growth < 1) continue;
      const p = world.screenOf(zone, i), y = p.y - 12;
      if (document.elementFromPoint(p.x, y)?.id === 'scene') return { x: p.x, y };
    }
    return null;
  });
}

/** Coupe de vrais arbres en touchant l'écran, jusqu'à la condition. */
export async function chopUntil(page: Page, done: () => boolean, max = 120): Promise<void> {
  for (let i = 0; i < max; i++) {
    if (await page.evaluate(done)) return;
    const p = await treePoint(page);
    if (p) await press(page, p.x, p.y);
    await page.waitForTimeout(60);
  }
  throw new Error('Condition jamais atteinte en coupant du bois');
}

/** Fait un tour complet à la main : couper, scier, livrer. */
export async function handRound(page: Page, wood = 1): Promise<void> {
  await page.waitForFunction(() => window.clairbois.game.progress('scierie') === null && window.clairbois.game.progress('camion') === null);
  await chopUntil(page, new Function(`return window.clairbois.game.state.wood >= ${wood}`) as () => boolean);
  await page.locator('#work-scierie').click();
  await page.waitForFunction(() => window.clairbois.game.canWork('camion') && window.clairbois.game.progress('scierie') === null);
  await page.locator('#work-camion').click();
}

/** Place une partie avancée, sans tutoriel. */
export async function rich(page: Page): Promise<void> {
  await page.evaluate(() => {
    const { game, world } = window.clairbois, s = game.state;
    Object.assign(s.producers, { apprenti: 12, bucheron: 7, scierie: 6, camion: 2 });
    Object.assign(s.operators, { scierie: true, camion: true });
    Object.assign(s.stats, { planksAllTime: 5000, soldAllTime: 4700 });
    Object.assign(s, { axe: 2, nursery: 3, zones: ['clairiere', 'sapiniere'], wood: 500, planks: 300, coins: 50_000, upgrades: ['pierre', 'gants', 'bottes', 'lame'], goal: 9, tutorial: 99 });
    game.invalidate();
    world.resync(false);
  });
}

/** Place une partie sur les terres enneigées, chaîne en route, avec une caisse sur chaque continent. */
export async function snowy(page: Page): Promise<void> {
  await rich(page);
  await page.evaluate(() => {
    const { game, world } = window.clairbois, s = game.state;
    s.coins = 2.5e12;
    s.seeds = s.seedsTotal = 48;
    game.openContinent('enneige');
    Object.assign(s.producers, { apprenti: 12, bucheron: 7, scierie: 8, etuve: 10, camion: 3 });
    Object.assign(s.operators, { scierie: true, etuve: true, camion: true });
    Object.assign(s, { axe: 2, nursery: 3, zones: ['clairiere', 'sapiniere'], wood: 3000, wet: 2000, planks: 1000, coins: 5e7, upgrades: ['poele'], goal: 8 });
    game.invalidate();
    world.resync(false);
  });
}

/** Affiche un onglet, qu'il soit déjà ouvert ou non. */
export async function openTab(page: Page, id: string): Promise<void> {
  const tab = page.locator(`[data-tab="${id}"]`);
  if (!(await tab.getAttribute('class'))!.includes('on') || !(await page.locator('.sheet').isVisible())) await tab.click();
}

/** Tout test échoue si la console affiche une erreur ou un avertissement. */
export const test = base.extend<{ quiet: void }>({
  quiet: [async ({ page }, use) => {
    const problems: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()} : ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`exception : ${e.message}`));
    await use();
    // Avertissements du pilote graphique ou de Firefox sur le filtrage des ombres de Three.js : sans effet sur le jeu.
    expect(problems.filter((p) => !/GPU stall due to ReadPixels|Depth texture comparison requests/.test(p))).toEqual([]);
  }, { auto: true }],
});
export { expect };
