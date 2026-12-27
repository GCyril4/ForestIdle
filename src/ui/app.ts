import { ACHIEVEMENT_BONUS, BONUS, CHOP, GOALS, MILESTONE_MULTIPLIER, SAWMILL_STAGES, ZONES, type BonusId, type StorageId, type WorkshopId, type ZoneId } from '../config/balance';
import { Sound } from '../audio/sound';
import { statValue, workshopDef } from '../core/economy';
import { formatNumber, formatPercent, formatRate } from '../core/format';
import type { Game } from '../core/game';
import { exportSave, importSave } from '../core/save';
import { createState } from '../core/state';
import type { Pwa } from '../pwa/pwa';
import { ZONE_CENTER } from '../render/layout';
import { Thumbs } from '../render/thumbs';
import { World, type BuildingId } from '../render/world';
import { iosInstallDialog, manualInstallDialog, offlineDialog, openDialog } from './dialogs';
import { h, replay, setClass, setHidden, setText, setVar } from './dom';
import { icon, type IconName } from './icons';
import { Shop, TABS, type TabId } from './shop';
import { Signs } from './signs';
import { count, goalValue } from './text';
import { Tutorial } from './tutorial';

const BONUS_TEXT: Record<BonusId, { name: string; label: string }> = {
  ecureuil: { name: 'Écureuil doré', label: 'Attraper l\'écureuil doré' },
  champignon: { name: 'Champignon doré', label: 'Cueillir le champignon doré' },
  montgolfiere: { name: 'Montgolfière', label: 'Saluer la montgolfière' },
};

const FULL_TEXT: Record<StorageId, { title: string; advice: string }> = {
  bois: { title: 'Parc à bois plein', advice: 'Sciez, ou améliorez la scierie pour l\'agrandir.' },
  planches: { title: 'Dépôt de planches plein', advice: 'Vendez, ou améliorez la scierie pour l\'agrandir.' },
};
/** Durée d'un détour de la caméra pour montrer une nouveauté, en secondes. */
const SHOWCASE_SECONDS = 4.5;

/** Bouton Retour d'Android et touche Échap, là où le navigateur le propose. */
interface Watcher { onclose: (() => void) | null; destroy(): void }
declare global { interface Window { CloseWatcher?: new () => Watcher } }

/** Interface complète : relie la partie, la scène, les sons et le DOM. */
export class App {
  readonly world: World;
  readonly sound = new Sound();
  readonly thumbs: Thumbs;
  readonly shop: Shop;
  readonly tutorial: Tutorial;
  private readonly canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
  private readonly ui = document.querySelector<HTMLElement>('#ui')!;
  private readonly wide = matchMedia('(min-width: 900px), (min-width: 640px) and (orientation: landscape)');
  private tab: TabId | null = null;
  private lastTab: TabId = 'equipe';
  private watcher: Watcher | null = null;

  private coins = h('b', { class: 'coins-value' }); private income = h('span', { class: 'income' });
  readonly signs: Signs; private warned = new Set<StorageId>();
  /** Où ramener la caméra après un détour. */
  private detour: { x: number; z: number; zoom: number; left: number } | null = null;
  private muteButton = h('button', { class: 'round', type: 'button', id: 'mute' });
  private installButton = h('button', { class: 'round install', type: 'button', id: 'install', 'aria-label': 'Installer le jeu', title: 'Installer le jeu' }, icon('install'));
  private goal = { root: h('button', { class: 'goal', type: 'button', id: 'goal' }), name: h('span', { class: 'goal-name' }), value: h('span', { class: 'goal-value' }), bar: h('i') };
  private boosts = h('div', { class: 'boosts' });
  private boostEls: Record<'frenzy' | 'boost', { root: HTMLElement; time: HTMLElement }>;
  private sawButton: { root: HTMLButtonElement; value: HTMLElement }; private sellButton: { root: HTMLButtonElement; value: HTMLElement };
  private zoneBar = h('nav', { class: 'zones', 'aria-label': 'Zones' }); private zoneButtons = new Map<ZoneId, HTMLButtonElement>();
  private tabs = new Map<TabId, HTMLButtonElement>();
  private sheet: HTMLElement; private sheetTitle = h('h2'); private sheetBody = h('div', { class: 'sheet-body' });
  private toasts = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
  private floaters: HTMLElement[] = []; private floaterIndex = 0; private floaterLayer = h('div', { class: 'floaters', 'aria-hidden': 'true' });
  private bonusButton = h('button', { class: 'bonus', type: 'button', id: 'bonus', hidden: true });
  private flash = h('div', { class: 'veil' });
  private slow = 0; private updateToast: HTMLElement | null = null;
  private pointers = new Map<number, { x: number; y: number; x0: number; y0: number; moved: boolean; target: { zone: ZoneId; tree: number } | null; building: BuildingId | null; hold: number }>();
  private pinch = 0;

  constructor(private game: Game, private pwa: Pwa, private hooks: { save: () => void; replace: (state: Game['state']) => void }) {
    this.world = new World(this.canvas, game, { floater: (x, y, kind, value) => this.float(x, y, kind, value), land: () => this.buzz(18) });
    this.signs = new Signs(game, this.world, (row) => { this.openTab('equipe'); this.shop.reveal(row); });
    this.thumbs = new Thumbs(this.world.stage.renderer);
    this.shop = new Shop(game, this.thumbs, { denied: () => this.sound.play('error'), prestige: () => this.confirmPrestige(), focusZone: (id) => { this.goTo(id); if (!this.wide.matches) this.openTab(null); } });

    const action = (id: string, ic: IconName, label: string, run: () => void) => {
      const value = h('span', { class: 'action-value' });
      const root = h('button', { class: 'action', type: 'button', id }, icon(ic), h('span', { class: 'action-text' }, h('b', {}, label), value));
      this.repeat(root, run);
      return { root, value };
    };
    this.sawButton = action('saw', 'saw', 'Scier', () => { if (!this.game.saw()) { this.deny(this.sawButton.root); if (this.game.isFull('planches')) this.signs.shake('planches'); } });
    this.sellButton = action('sell', 'sell', 'Vendre', () => { if (!this.game.sell()) this.deny(this.sellButton.root); });

    const boost = (key: string, name: string) => { const time = h('b'); return { root: h('div', { class: `boost ${key}`, hidden: true }, h('span', {}, name), time), time }; };
    this.boostEls = { frenzy: boost('frenzy', `Coupe ×${BONUS.frenzyMultiplier}`), boost: boost('boost', `Équipe ×${BONUS.boostMultiplier}`) };
    this.boosts.append(this.boostEls.frenzy.root, this.boostEls.boost.root);

    this.goal.root.append(icon('trophy'), h('span', { class: 'goal-text' }, this.goal.name, h('span', { class: 'bar' }, this.goal.bar)), this.goal.value);
    this.goal.root.addEventListener('click', () => { if (!this.game.claimGoal()) this.openTab('succes'); });
    this.muteButton.addEventListener('click', () => { this.game.state.settings.muted = !this.game.state.settings.muted; this.applySettings(); this.sound.unlock(); this.sound.play('open'); this.hooks.save(); });
    this.installButton.addEventListener('click', () => this.install());

    const hud = h('header', { class: 'hud' },
      h('div', { class: 'coins', id: 'coins' }, icon('coin'), this.coins, this.income),
      h('div', { class: 'hud-buttons' }, this.installButton, this.muteButton, h('button', { class: 'round', type: 'button', id: 'settings', 'aria-label': 'Réglages', title: 'Réglages', click: () => this.settings() }, icon('gear'))));

    const nav = h('nav', { class: 'tabs', 'aria-label': 'Boutique' });
    for (const t of TABS) {
      const b = h('button', { class: 'tab', type: 'button', 'data-tab': t.id, click: () => this.openTab(this.tab === t.id && !this.wide.matches ? null : t.id) }, icon(t.icon), h('span', {}, t.name), h('i', { class: 'dot' }));
      this.tabs.set(t.id, b);
      nav.append(b);
    }
    this.sheet = h('section', { class: 'sheet', 'aria-label': 'Boutique' }, h('div', { class: 'sheet-head' }, this.sheetTitle, h('button', { class: 'round', type: 'button', id: 'close-sheet', 'aria-label': 'Fermer', click: () => this.openTab(null) }, icon('close'))), this.sheetBody);
    for (const z of ZONES) {
      const b = h('button', { class: 'zone', type: 'button', 'aria-label': z.name, title: z.name, 'data-zone': z.id, hidden: true, click: () => { this.goTo(z.id); this.sound.play('open'); } }, this.thumbs.image(`tree:${z.id}`));
      this.zoneButtons.set(z.id, b);
      this.zoneBar.append(b);
    }
    this.bonusButton.addEventListener('pointerdown', (e) => { e.preventDefault(); this.sound.unlock(); this.game.takeBonus(); });
    this.bonusButton.addEventListener('click', () => this.game.takeBonus());

    this.tutorial = new Tutorial(game, {
      tree: () => this.tutorialTree(),
      element: (sel) => this.pointAt(sel),
      openTab: () => this.tab, permanentPanel: () => this.wide.matches,
    });
    const play = h('div', { class: 'play' }, this.signs.root, this.floaterLayer, this.bonusButton, hud, h('div', { class: 'under-hud' }, this.goal.root, this.boosts), this.zoneBar, h('div', { class: 'actions' }, this.sawButton.root, this.sellButton.root));
    this.ui.append(play, this.sheet, nav, this.toasts, this.tutorial.root, this.flash);
    for (let i = 0; i < 26; i++) { const f = h('span'); this.floaters.push(f); this.floaterLayer.append(f); }

    this.input();
    this.listen();
    this.applySettings();
    this.pwa.onChange(() => this.onPwa());
    this.onPwa();
    const layout = () => { if (this.wide.matches) this.openTab(this.lastTab, true); else this.openTab(null, true); };
    this.wide.addEventListener('change', layout);
    layout();
    this.refresh(1);
    this.measure(true);
  }

  /* -------------------------------------------------------------- Onglets */

  openTab(id: TabId | null, silent = false): void {
    if (id === null && this.wide.matches) return;
    if (id === this.tab) return;
    if (!silent) this.sound.play(id ? 'open' : 'close');
    this.tab = id;
    for (const [k, b] of this.tabs) { setClass(b, 'on', k === id); b.setAttribute('aria-expanded', String(k === id)); }
    setClass(this.ui, 'sheet-open', id !== null);
    this.watchBack(id !== null && !this.wide.matches);
    if (id) {
      this.lastTab = id;
      setText(this.sheetTitle, TABS.find((t) => t.id === id)!.title);
      this.shop.update(id);
      this.sheetBody.replaceChildren(this.shop.panels[id]);
      this.sheetBody.scrollTop = 0;
    }
    this.sheet.inert = id === null;
    this.measure();
  }

  /** Sur téléphone, « Retour » ferme le panneau au lieu de quitter le jeu. */
  private watchBack(open: boolean): void {
    if (!window.CloseWatcher || open === !!this.watcher) return;
    if (!open) { this.watcher?.destroy(); this.watcher = null; return; }
    this.watcher = new window.CloseWatcher();
    this.watcher.onclose = () => { this.watcher = null; this.openTab(null); };
  }

  /** Montre un bâtiment qui vient de changer, puis revient où le joueur regardait. */
  private showcase(id: BuildingId): void {
    const st = this.world.stage, at = this.world.positionOf(id);
    if (!at) return;
    this.detour ??= { ...st.view, left: 0 };
    this.detour.left = SHOWCASE_SECONDS;
    st.focus(at.x, at.z);
    st.setZoom(1.35);
  }
  private endShowcase(restore: boolean): void {
    if (restore && this.detour) { this.world.stage.focus(this.detour.x, this.detour.z); this.world.stage.setZoom(this.detour.zoom); }
    this.detour = null;
  }

  goTo(id: ZoneId): void { this.endShowcase(false); this.signs.hide(); this.game.selectZone(id); this.world.focusZone(id); this.world.stage.setZoom(1); }

  /** Indique à la caméra la partie de l'écran réellement visible. */
  private measure(instant = false): void {
    const c = this.canvas.getBoundingClientRect();
    const hud = this.ui.querySelector('.under-hud')!.getBoundingClientRect(), actions = this.ui.querySelector('.actions')!.getBoundingClientRect();
    const open = this.tab !== null && !this.wide.matches;
    const sheetTop = window.innerHeight - this.sheet.offsetHeight - (this.ui.querySelector('.tabs') as HTMLElement).offsetHeight;
    const insets = { top: Math.max(0, hud.top - c.top + 24), left: 0, right: 0, bottom: Math.max(0, c.bottom - (open ? sheetTop : actions.top)) };
    this.world.stage.insets = insets;
    this.signs.top = this.goal.root.getBoundingClientRect().bottom - c.top + 4;
    if (instant) this.world.stage.snapInsets();
  }

  /* ------------------------------------------------------------ Gestes */

  /** Bouton qui répète son action tant qu'on le maintient. */
  private repeat(el: HTMLButtonElement, run: () => void): void {
    let timer = 0;
    const stop = () => { clearTimeout(timer); timer = 0; };
    const again = () => { run(); timer = window.setTimeout(again, 260); };
    el.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; this.sound.unlock(); run(); stop(); timer = window.setTimeout(again, 420); });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave', 'blur']) el.addEventListener(t, stop);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    // Clavier et lecteurs d'écran : un clic sans pointeur (detail = 0).
    el.addEventListener('click', (e) => { if (e.detail === 0) { this.sound.unlock(); run(); } });
  }
  private deny(el: HTMLElement): void { replay(el, 'nope'); this.sound.play('error'); }

  private chop(px: number, py: number): { zone: ZoneId; tree: number } | null {
    const hit = this.world.pick(px, py);
    if (hit) this.game.hit(hit.zone, hit.tree);
    return hit;
  }

  private input(): void {
    const c = this.canvas, stage = this.world.stage;
    let tapped: BuildingId | null = null;
    const local = (e: PointerEvent) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    c.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      this.sound.unlock();
      if (this.tab && !this.wide.matches) { this.openTab(null); return; }
      const p = local(e);
      c.setPointerCapture(e.pointerId);
      this.signs.hide();
      const target = this.chop(p.x, p.y), building = target ? null : this.world.buildingAt(p.x, p.y);
      this.pointers.set(e.pointerId, { ...p, x0: p.x, y0: p.y, moved: false, target, building, hold: -0.35 });
      this.pinch = 0;
    });
    c.addEventListener('pointermove', (e) => {
      const p = local(e), known = this.pointers.get(e.pointerId);
      if (!known) { if (e.pointerType === 'mouse') { const tree = !!this.world.pick(p.x, p.y); setClass(c, 'over-tree', tree); setClass(c, 'over-building', !tree && !!this.world.buildingAt(p.x, p.y)); } return; }
      const dx = p.x - known.x, dy = p.y - known.y;
      known.x = p.x; known.y = p.y;
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()] as [typeof known, typeof known];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (!this.pinch) this.pinch = d;
        else if (Math.abs(d - this.pinch) > 3 && (a.moved || b.moved)) { stage.zoomBy(d / this.pinch); this.pinch = d; }
        if (Math.hypot(p.x - known.x0, p.y - known.y0) > 24) known.moved = true;
        return;
      }
      if (!known.moved && Math.hypot(p.x - known.x0, p.y - known.y0) > 14) known.moved = true;
      if (known.moved) { this.endShowcase(false); stage.pan(dx, dy); }
    });
    const end = (e: PointerEvent) => { this.pointers.delete(e.pointerId); this.pinch = 0; };
    c.addEventListener('pointerup', (e) => {
      const p = this.pointers.get(e.pointerId);
      tapped = p && !p.moved && this.pointers.size === 1 ? p.building : null;
      end(e);
    });
    // La fiche s'ouvre au clic qui suit : affichée dès le relâchement, elle recevrait elle-même ce clic.
    c.addEventListener('click', () => { if (tapped) { this.signs.show(tapped); this.sound.play('open'); } tapped = null; });
    c.addEventListener('pointercancel', end);
    c.addEventListener('wheel', (e) => { e.preventDefault(); stage.zoomBy(Math.exp(-e.deltaY * 0.0012)); }, { passive: false });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('pointerdown', () => this.sound.unlock(), { capture: true });
    window.addEventListener('keydown', (e) => this.key(e));
    window.addEventListener('resize', () => this.measure());
    // iOS : bloque le zoom par pincement de la page elle-même.
    document.addEventListener('gesturestart', (e) => e.preventDefault());
  }

  private key(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, select');
    if (typing) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') this.openTab(null);
    else if (e.repeat) return;
    else if (k === 's') this.game.saw();
    else if (k === 'v') this.game.sell();
    else if (k === 'm') this.muteButton.click();
    else if (k === 'c' || (k === ' ' && !(e.target instanceof HTMLButtonElement))) { e.preventDefault(); this.sound.unlock(); this.chopAny(); }
    else if (['1', '2', '3', '4'].includes(k)) this.openTab(TABS[Number(k) - 1]!.id);
    else if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(k) && e.target === document.body) { e.preventDefault(); this.world.stage.pan(k === 'arrowleft' ? 90 : k === 'arrowright' ? -90 : 0, k === 'arrowup' ? 90 : k === 'arrowdown' ? -90 : 0); }
  }
  /** Au clavier : frappe l'arbre adulte entamé, sinon le premier disponible. */
  private chopAny(): void {
    const s = this.game.state, zone = s.zone, trees = s.trees[zone];
    let best = -1;
    trees.forEach((t, i) => { if (t.growth >= 1 && (best < 0 || t.hp < trees[best]!.hp)) best = i; });
    this.game.hit(zone, best < 0 ? 0 : best);
  }

  /** Où poser la main du tutoriel pour montrer un bouton. Panneau ouvert par-dessus : montre comment le fermer. */
  private pointAt(selector: string): { x: number; y: number } | null {
    let el = document.querySelector(selector);
    if (el && this.tab && !this.wide.matches && !el.closest('.sheet, .tabs')) el = document.querySelector('#close-sheet');
    const r = el?.getBoundingClientRect();
    return r?.width ? { x: r.left + r.width / 2, y: r.top + r.height * 0.6 } : null;
  }
  /** Un arbre adulte bien visible, que rien ne recouvre. */
  private tutorialTree(): { x: number; y: number } | null {
    if (this.tab && !this.wide.matches) return this.pointAt('#close-sheet');
    const trees = this.game.state.trees.clairiere, r = this.canvas.getBoundingClientRect();
    const hidden = [...this.ui.querySelectorAll('.hud, .goal, .bubble, .actions, .sign')].map((e) => e.getBoundingClientRect());
    let first: { x: number; y: number } | null = null;
    for (const i of [0, 2, 1, 5, 3, 4, ...trees.keys()]) {
      if (trees[i]!.growth < 1) continue;
      const p = this.world.screenOf('clairiere', i), at = { x: p.x + r.left, y: p.y + r.top - 14 };
      first ??= at;
      if (at.x > r.left + 30 && at.x < r.right - 60 && hidden.every((b) => at.x < b.left - 10 || at.x > b.right + 10 || at.y < b.top - 10 || at.y > b.bottom + 34)) return at;
    }
    return first;
  }

  /* ---------------------------------------------------------- Événements */

  private listen(): void {
    const g = this.game, snd = this.sound;
    g.on('chop', (e) => { snd.play(e.crit ? 'crit' : 'chop'); if (e.crit) this.buzz(12); if (e.felled) snd.play('fall'); if (e.full) { this.signs.shake('bois'); this.warnFull('bois'); } });
    g.on('tend', () => snd.play('tend'));
    g.on('saw', () => { snd.play('saw'); replay(this.sawButton.root, 'pop'); });
    g.on('sell', () => { snd.play('sell'); replay(this.sellButton.root, 'pop'); replay(this.coins.parentElement!, 'pop'); });
    g.on('buy', (e) => {
      snd.play(e.kind === 'zone' ? 'zone' : e.kind === 'producer' || e.kind === 'nursery' || e.kind === 'workshop' ? 'buy' : 'upgrade');
      this.buzz(10);
      if (e.kind === 'zone') { const z = ZONES.find((x) => x.id === e.id)!; this.toast('forest', `${z.name} est ouverte`, 'De nouveaux arbres à couper.'); if (!this.wide.matches) this.openTab(null); }
      if (e.kind === 'workshop' && g.state.workshops[e.id as WorkshopId] === 1) { const d = workshopDef(e.id as WorkshopId); this.toast('plank', `Nouveau : ${d.name.toLowerCase()}`, d.text, { important: true }); this.showcase(d.id); }
      this.slow = 0;
    });
    g.on('evolve', (e) => {
      const stage = SAWMILL_STAGES[e.stage - 1]!;
      snd.play('zone');
      this.toast('saw', e.stage === 1 ? 'Votre scierie est ouverte' : `Nouvelle allure : ${stage.name.toLowerCase()}`, e.stage === 1 ? stage.text : `${stage.text} Vitesse ×${MILESTONE_MULTIPLIER}.`, { important: e.stage > 1 });
      this.showcase('scierie');
    });
    g.on('goal', (e) => { snd.play('goal'); this.toast('trophy', 'Objectif atteint', `+${count(e.coins, 'pièce')}`); this.slow = 0; });
    g.on('achievement', (e) => { snd.play('achievement'); this.toast('trophy', e.achievement.name, `Production +${formatPercent(ACHIEVEMENT_BONUS)} pour toujours`); });
    g.on('bonusSpawn', (e) => { snd.play('bonus'); this.bonusButton.setAttribute('aria-label', BONUS_TEXT[e.id].label); });
    g.on('bonusTaken', (e) => {
      snd.play('take'); this.buzz(25);
      this.toast(e.id === 'ecureuil' ? 'coin' : 'axe', BONUS_TEXT[e.id].name, e.coins ? `+${formatNumber(e.coins)} pièces` : e.id === 'champignon' ? `Coups de hache ×${BONUS.frenzyMultiplier} pendant ${Math.round(e.duration)} s` : `Toute l'équipe ×${BONUS.boostMultiplier} pendant ${Math.round(e.duration)} s`);
    });
    g.on('prestige', () => snd.play('prestige'));
  }

  /** Explique un stock plein la première fois, à un joueur qui découvre la scierie. */
  private warnFull(id: StorageId): void {
    const s = this.game.state;
    if (this.warned.has(id) || this.tutorial.active || s.producers.scierie > 5 || s.stats.prestiges > 0) return;
    this.warned.add(id);
    this.toast(id === 'bois' ? 'log' : 'plank', FULL_TEXT[id].title, FULL_TEXT[id].advice);
  }

  private buzz(ms: number): void { if (this.game.state.settings.haptics) navigator.vibrate?.(ms); }

  private float(x: number, y: number, kind: string, value: number): void {
    const el = this.floaters[this.floaterIndex++ % this.floaters.length]!;
    setText(el, kind === 'plein' ? 'Stock plein' : `+${formatNumber(Math.max(1, value))}`);
    el.className = '';
    void el.offsetWidth;
    // En éventail : des coups rapprochés au même endroit restent lisibles.
    const lane = [0, -1, 1, -0.5, 0.5][this.floaterIndex % 5]!;
    el.style.left = `${Math.round(x + lane * 38)}px`;
    el.style.top = `${Math.round(y - Math.abs(lane) * 12)}px`;
    el.className = `go ${kind}`;
  }

  /** `important` : le message reste plus longtemps et aucun autre ne le chasse. Avec une action, il reste jusqu'au choix. */
  toast(ic: IconName, title: string, text: string, o: { action?: { label: string; run: () => void }; important?: boolean } = {}): HTMLElement {
    const { action } = o, sticky = !!action || !!o.important;
    const el = h('div', { class: `toast${sticky ? ' sticky' : ''}` }, icon(ic), h('div', {}, h('b', {}, title), h('span', {}, text)), action ? h('button', { class: 'small', type: 'button', click: action.run }, action.label) : null);
    const plain = [...this.toasts.children].filter((t) => !t.classList.contains('sticky'));
    if (plain.length >= 2 && !sticky) plain[0]!.remove();
    this.toasts.append(el);
    if (!action) window.setTimeout(() => { el.classList.add('out'); window.setTimeout(() => el.remove(), 260); }, sticky ? 6000 : 3200);
    return el;
  }

  showOffline(report: Parameters<typeof offlineDialog>[0]): void { offlineDialog(report, () => { this.sound.unlock(); this.sound.play('sell'); }); }

  /* ------------------------------------------------------------ Fenêtres */

  private confirmPrestige(): void {
    const n = this.game.pendingSeeds();
    openDialog({
      title: 'Nouvelle forêt', cls: 'prestige-dialog',
      body: [
        h('div', { class: 'seed-gain' }, this.thumbs.image('seed:or'), h('b', {}, `+${formatNumber(n)} graines d'or`)),
        h('p', {}, h('b', {}, 'Vous gardez : '), 'les graines, l\'héritage, les succès et les objectifs.'),
        h('p', {}, h('b', {}, 'Vous recommencez : '), 'pièces, hache, équipe, scierie, ateliers, améliorations, zones et pépinière.'),
      ],
      actions: [{ label: 'Pas encore', kind: 'plain' }, { label: 'Replanter', run: () => this.doPrestige() }],
    });
  }
  private doPrestige(): void {
    replay(this.flash, 'wipe');
    this.openTab(null);
    window.setTimeout(() => {
      const seeds = this.game.prestige();
      if (!seeds) return;
      this.hooks.save();
      this.toast('seed', 'Une nouvelle forêt pousse', `+${formatNumber(seeds)} graines d'or`);
      window.setTimeout(() => this.openTab('foret'), 1500);
    }, 620);
  }

  private install(): void {
    const mode = this.pwa.mode;
    if (mode === 'prompt') void this.pwa.install();
    else if (mode === 'ios') iosInstallDialog();
    else manualInstallDialog();
  }
  private onPwa(): void {
    const mode = this.pwa.mode;
    setHidden(this.installButton, !(mode === 'prompt' || mode === 'ios'));
    if (this.pwa.updateReady && !this.updateToast) {
      this.updateToast = this.toast('install', 'Nouvelle version prête', 'Votre partie est conservée.', { action: { label: 'Mettre à jour', run: () => { this.hooks.save(); void this.pwa.update(); } } });
    }
  }

  private applySettings(): void {
    const st = this.game.state.settings;
    this.sound.configure(st.muted, st.effects, st.ambience);
    this.muteButton.replaceChildren(icon(st.muted ? 'mute' : 'sound'));
    this.muteButton.setAttribute('aria-label', st.muted ? 'Activer le son' : 'Couper le son');
    this.muteButton.setAttribute('aria-pressed', String(st.muted));
    this.muteButton.title = st.muted ? 'Activer le son' : 'Couper le son';
    if (this.world.stage.quality !== st.quality) this.world.stage.setQuality(st.quality);
  }

  private settings(): void {
    this.sound.play('open');
    const st = this.game.state.settings;
    const range = (label: string, key: 'effects' | 'ambience') => h('label', { class: 'field' }, h('span', {}, label), h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: st[key], style: `--fill:${st[key] * 100}%`, input: (e) => { const el = e.target as HTMLInputElement; st[key] = Number(el.value); el.style.setProperty('--fill', `${st[key] * 100}%`); if (st.muted) st.muted = false; this.applySettings(); if (key === 'effects') this.sound.play('chop'); } }));
    const quality = h('select', { change: (e) => { st.quality = (e.target as HTMLSelectElement).value as typeof st.quality; this.applySettings(); } }, ...([['auto', 'Auto'], ['haute', 'Haute'], ['basse', 'Économique']] as const).map(([v, l]) => h('option', { value: v, selected: st.quality === v }, l)));
    const haptics = h('input', { type: 'checkbox', checked: st.haptics, change: (e) => { st.haptics = (e.target as HTMLInputElement).checked; } });
    const mode = this.pwa.mode;
    let d: HTMLDialogElement;
    const button = (label: string, run: () => void, kind = 'plain') => h('button', { class: `big ${kind} ready`, type: 'button', click: run }, label);
    d = openDialog({
      title: 'Réglages', onClose: () => this.hooks.save(),
      body: [
        range('Effets', 'effects'), range('Ambiance et musique', 'ambience'),
        h('label', { class: 'field' }, h('span', {}, 'Qualité de l\'image'), quality),
        'vibrate' in navigator ? h('label', { class: 'field' }, h('span', {}, 'Vibrations'), haptics) : '',
        mode === 'installed' ? '' : button('Installer le jeu', () => { d.close(); this.install(); }, 'gold'),
        h('h3', {}, 'Sauvegarde'),
        h('p', { class: 'hint' }, 'La partie est enregistrée toute seule sur cet appareil. Exportez-la pour la garder ou la déplacer.'),
        h('div', { class: 'pair' }, button('Exporter', () => { d.close(); this.exportDialog(); }), button('Importer', () => { d.close(); this.importDialog(); })),
        button('Tout effacer', () => { d.close(); this.resetDialog(); }, 'danger'),
        h('p', { class: 'hint about' }, 'Clairbois. Raccourcis clavier : espace pour couper, S pour scier, V pour vendre, 1 à 4 pour les onglets, M pour le son.'),
      ],
    });
  }

  private exportDialog(): void {
    const code = exportSave(this.game.state);
    const area = h('textarea', { readonly: true, rows: 5, 'aria-label': 'Code de sauvegarde', id: 'export-code' });
    area.value = code;
    const status = h('p', { class: 'hint', role: 'status' }, 'Gardez ce texte en lieu sûr : il contient toute votre partie.');
    openDialog({
      title: 'Exporter la partie', body: [area, status],
      actions: [
        { label: 'Fichier', kind: 'plain', run: () => {
          const url = URL.createObjectURL(new Blob([code], { type: 'text/plain' }));
          const a = h('a', { href: url, download: `clairbois-${new Date().toISOString().slice(0, 10)}.txt` });
          a.click();
          window.setTimeout(() => URL.revokeObjectURL(url), 5000);
          return false;
        } },
        { label: 'Copier', run: () => {
          area.select();
          const ok = () => setText(status, 'Copié dans le presse-papiers.'), fail = () => setText(status, 'Copie refusée : sélectionnez le texte et copiez-le à la main.');
          if (navigator.clipboard) navigator.clipboard.writeText(code).then(ok, fail); else fail();
          return false;
        } },
      ],
    });
  }

  private importDialog(): void {
    const area = h('textarea', { rows: 5, placeholder: 'Collez votre code ici', 'aria-label': 'Code de sauvegarde', id: 'import-code' });
    const status = h('p', { class: 'hint', role: 'status' }, 'La partie importée remplace celle de cet appareil.');
    const fileName = h('span', {}, 'Choisir un fichier');
    const file = h('input', { type: 'file', accept: '.txt,text/plain', 'aria-label': 'Choisir un fichier de sauvegarde', change: (e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) { setText(fileName, f.name); void f.text().then((t) => { area.value = t; }); } } });
    openDialog({
      title: 'Importer une partie', body: [area, h('label', { class: 'file big plain ready' }, file, fileName), status],
      actions: [{ label: 'Annuler', kind: 'plain' }, { label: 'Importer', run: () => {
        try { this.hooks.replace(importSave(area.value, Date.now())); this.applySettings(); this.toast('check', 'Partie importée', 'Bon retour dans votre forêt.'); return true; } catch (err) { setText(status, (err as Error).message); replay(status, 'nope'); return false; }
      } }],
    });
  }

  private resetDialog(): void {
    openDialog({
      title: 'Tout effacer ?', body: [h('p', {}, 'Votre partie, vos graines et vos succès seront supprimés de cet appareil. Cette action est définitive.')],
      actions: [{ label: 'Annuler', kind: 'plain', focus: true }, { label: 'Tout effacer', kind: 'danger', run: () => { const settings = this.game.state.settings; this.hooks.replace({ ...createState(Date.now()), settings }); } }],
    });
  }

  /** Un autre onglet a pris la main : deux parties ouvertes s'écraseraient. */
  showTaken(resume: () => void): void {
    openDialog({ title: 'Partie ouverte ailleurs', closable: false, body: [h('p', {}, 'Clairbois est ouvert dans un autre onglet. Cette page est en pause pour protéger votre sauvegarde.')], actions: [{ label: 'Reprendre ici', run: resume }] });
  }

  /* --------------------------------------------------------- Mise à jour */

  frame(dt: number): void {
    // Garder le doigt sur un arbre continue de couper.
    for (const p of this.pointers.values()) {
      if (p.moved || !p.target || this.pointers.size > 2) continue;
      p.hold += dt;
      if (p.hold >= 1 / CHOP.holdPerSecond) { p.hold = 0; p.target = this.chop(p.x, p.y); }
    }
    this.world.render(dt);
    this.thumbs.update();
    if (this.detour && (this.detour.left -= dt) <= 0) this.endShowcase(true);
    this.signs.frame(dt);
    this.sound.night = this.world.stage.day > 0.66 && this.world.stage.day < 0.93 ? 1 : 0;
    const b = this.world.bonusScreen();
    const catchable = !!b && !!this.game.state.bonus;
    setHidden(this.bonusButton, !catchable);
    if (b && catchable) this.bonusButton.style.transform = `translate3d(${Math.round(Math.min(this.world.stage.width - 36, Math.max(36, b.x)))}px, ${Math.round(Math.min(this.world.stage.height - 36, Math.max(110, b.y)))}px, 0)`;
    this.slow -= dt;
    if (this.slow <= 0) this.refresh(0.1);
  }

  private refresh(every: number): void {
    this.slow = every;
    const g = this.game, s = g.state, r = g.rates;
    setText(this.coins, formatNumber(s.coins));
    setText(this.income, g.income > 0.05 ? `+${formatRate(g.income)}/s` : '');
    this.signs.update();
    if (g.isFull('planches') && s.producers.camion === 0) this.warnFull('planches');
    const saw = g.sawBatch(), sell = g.sellBatch();
    setText(this.sawButton.value, saw >= 1 ? count(saw * r.plankYield, 'planche') : s.wood >= 1 ? 'Dépôt plein' : g.draining('bois') ? 'Tout est scié' : 'Coupez du bois');
    setText(this.sellButton.value, sell >= 1 ? `+${count(sell * r.salePrice, 'pièce')}` : g.draining('planches') ? 'Tout est vendu' : 'Pas de planches');
    setClass(this.sawButton.root, 'ready', saw >= 1); setClass(this.sellButton.root, 'ready', sell >= 1);

    const goal = g.currentGoal();
    setHidden(this.goal.root, !goal);
    if (goal) {
      const k = g.goalProgress(), done = k >= 1;
      setText(this.goal.name, goal.name);
      setText(this.goal.value, done ? `Prendre ${formatNumber(g.goalReward(goal))}` : goal.target > 1 ? `${goalValue(goal.stat, Math.min(goal.target, statValue(s, goal.stat)))}/${goalValue(goal.stat, goal.target)}` : `+${formatNumber(g.goalReward(goal))}`);
      setClass(this.goal.root, 'done', done);
      setVar(this.goal.bar, '--k', String(Math.round(k * 100) / 100));
      this.goal.root.setAttribute('aria-label', `Objectif ${s.goal + 1} sur ${GOALS.length} : ${goal.name}`);
    }
    for (const k of ['frenzy', 'boost'] as const) { setHidden(this.boostEls[k].root, s.boosts[k] <= 0); setText(this.boostEls[k].time, `${Math.ceil(s.boosts[k])} s`); }

    const many = s.zones.length > 1;
    setHidden(this.zoneBar, !many);
    const t = this.world.stage.target;
    let near: ZoneId = 'clairiere', best = Infinity;
    for (const id of s.zones) { const c = ZONE_CENTER[id], d = Math.hypot(c.x - t.x, c.z - t.z); if (d < best) { best = d; near = id; } }
    if (this.pointers.size && [...this.pointers.values()].some((p) => p.moved)) g.selectZone(near);
    for (const [id, b] of this.zoneButtons) { setHidden(b, !s.zones.includes(id)); setClass(b, 'on', id === near); }
    for (const [id, b] of this.tabs) setClass(b, 'news', this.shop.hasNews(id));
    if (this.tab) this.shop.update(this.tab);
    this.tutorial.update(every);
    setClass(this.ui, 'teaching', this.tutorial.active);
    this.measure();
  }
}
