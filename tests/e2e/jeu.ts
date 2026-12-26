import { expect, test as base, type Page } from '@playwright/test';
import type { Game } from '../../src/core/game';
import type { Pwa } from '../../src/pwa/pwa';
import type { App } from '../../src/ui/app';

export interface Hook { game: Game; app: App; world: App['world']; pwa: Pwa; save: () => void }
declare global { interface Window { clairbois: Hook } }

/** Ouvre le jeu et attend qu'il tourne. */
export async function open(page: Page, url = '#test'): Promise<void> {
  await page.goto(url);
  await started(page);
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

/** Place une partie avancée, sans tutoriel. */
export async function rich(page: Page): Promise<void> {
  await page.evaluate(() => {
    const { game, world } = window.clairbois, s = game.state;
    Object.assign(s.producers, { apprenti: 12, bucheron: 7, scierie: 6, camion: 2 });
    Object.assign(s, { axe: 2, nursery: 3, zones: ['clairiere', 'sapiniere'], wood: 5000, planks: 1800, coins: 50_000, upgrades: ['pierre', 'gants', 'bottes', 'lame'], goal: 9, tutorial: 99 });
    game.invalidate();
    world.resync(false);
  });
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
