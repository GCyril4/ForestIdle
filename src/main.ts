import { Game } from './core/game';
import { World } from './render/world';
const game = new Game();
const world = new World(document.querySelector('canvas')!, game, { floater: () => {}, land: () => {} });
let last = performance.now();
const loop = (t: number) => { const dt = Math.max(0, Math.min(0.1, (t - last) / 1000)); last = t; game.tick(dt); world.render(dt); requestAnimationFrame(loop); };
requestAnimationFrame(loop);
Object.assign(window, { clairbois: { game, world } });
