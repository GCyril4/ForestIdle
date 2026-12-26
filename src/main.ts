import './ui/style.css';
import { Game } from './core/game';
import { readSave, writeSave, type Storage } from './core/save';
import { Pwa } from './pwa/pwa';
import { App } from './ui/app';

const AUTOSAVE_SECONDS = 10;
/** La copie de secours suit la partie avec un peu de retard : une fois toutes les 30 sauvegardes, soit 5 minutes. */
const ROTATE_EVERY = 30;
const LONG_FRAME = 1.5;

/** Stockage local, ou mémoire seule si le navigateur le refuse. */
function openStorage(): { storage: Storage; durable: boolean } {
  try {
    localStorage.setItem('clairbois.test', '1');
    localStorage.removeItem('clairbois.test');
    return { storage: localStorage, durable: true };
  } catch {
    const data = new Map<string, string>();
    return { storage: { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) }, durable: false };
  }
}

function start(): void {
  const { storage, durable } = openStorage();
  const loaded = readSave(storage, Date.now());
  const game = new Game(loaded.state);
  const pwa = new Pwa();
  let owner = true, running = false, last = 0, saveIn = AUTOSAVE_SECONDS, leftAt = Date.now(), saves = 0;
  // En pause, l'heure enregistrée reste celle du départ : l'absence sera bien comptée au retour.
  const save = () => { if (owner) writeSave(storage, game.state, running ? Date.now() : leftAt, saves++ % ROTATE_EVERY === 1); saveIn = AUTOSAVE_SECONDS; };

  const app = new App(game, pwa, { save, replace: (state) => { game.load(state); save(); } });

  // La progression faite en l'absence du joueur est calculée au chargement et à chaque retour.
  const catchUp = (seconds: number) => { const report = game.catchUp(seconds); if (report) app.showOffline(report); save(); };
  if (loaded.found) catchUp((Date.now() - loaded.state.savedAt) / 1000);
  if (loaded.recovered) app.toast('check', loaded.found ? 'Sauvegarde récupérée' : 'Sauvegarde illisible', loaded.found ? 'La dernière était abîmée, la précédente a été reprise.' : 'Une nouvelle partie commence.', { important: true });
  if (!durable) app.toast('lock', 'Sauvegarde impossible', 'Ce navigateur bloque le stockage. Exportez votre partie avant de partir.', { important: true });

  const loop = (now: number) => {
    if (!running) return;
    requestAnimationFrame(loop);
    const dt = Math.max(0, (now - last) / 1000);
    last = now;
    if (dt > LONG_FRAME) catchUp(dt); else game.tick(dt);
    app.frame(Math.min(dt, 0.25));
    saveIn -= dt;
    if (saveIn <= 0) save();
  };
  const resume = () => { if (running || !owner || document.hidden) return; running = true; last = performance.now(); requestAnimationFrame(loop); };
  const pause = () => { running = false; leftAt = Date.now(); };

  // En arrière-plan : aucun rendu, aucun son, partie enregistrée.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (running) save(); pause(); app.sound.pause(); return; }
    if (!owner) return;
    const away = (Date.now() - leftAt) / 1000;
    leftAt = Date.now();
    catchUp(away);
    app.sound.resume();
    resume();
  });
  window.addEventListener('pagehide', save);

  // Une seule page active à la fois : la dernière ouverte gagne.
  if ('BroadcastChannel' in window) {
    const channel = new BroadcastChannel('clairbois');
    const claim = () => channel.postMessage('ici');
    channel.onmessage = () => {
      if (!owner) return;
      save();
      owner = false;
      pause();
      app.sound.pause();
      app.showTaken(() => { game.load(readSave(storage, Date.now()).state); owner = true; claim(); app.sound.resume(); resume(); });
    };
    claim();
  }

  game.on('buy', () => { saveIn = Math.min(saveIn, 1); });
  resume();
  document.documentElement.classList.add('ready');
  pwa.register();
  if (import.meta.env.DEV || location.hash === '#test') Object.assign(window, { clairbois: { game, world: app.world, app, pwa, save } });
}

try {
  start();
} catch (error) {
  console.error(error);
  document.documentElement.classList.add('failed');
}
