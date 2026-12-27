import { CONTINENTS, type ContinentId } from '../config/balance';
import { formatNumber, formatRate, formatTidy } from '../core/format';
import type { Game } from '../core/game';
import { continentDef } from '../core/state';
import type { Thumbs } from '../render/thumbs';
import { h, replay, setClass, setHidden, setText, setVar } from './dom';
import { icon } from './icons';

export interface MapHooks { /** Le joueur part pour un continent déjà ouvert, ou le premier. */ go: (id: ContinentId) => void; open: (id: ContinentId) => void; denied: () => void; closed: () => void }

/** Carte du monde, plein écran : une île par continent, et la fiche de celle qu'on touche. */
export class WorldMap {
  private readonly dialog: HTMLDialogElement;
  private isles = new Map<ContinentId, { root: HTMLButtonElement; tag: HTMLElement }>();
  private card = { root: h('div', { class: 'isle-card' }), name: h('b', { class: 'isle-name' }), rule: h('p'), box: h('div', { class: 'isle-box' }), bar: h('i'), go: h('button', { class: 'big gold', type: 'button', id: 'map-go' }), label: h('span'), price: h('span', { class: 'cost' }) };
  private closeButton = h('button', { class: 'round', type: 'button', 'aria-label': 'Fermer', id: 'map-close' }, icon('close'));
  private title = h('h2');
  private chosen: ContinentId = 'tempere';

  constructor(private game: Game, thumbs: Thumbs, private hooks: MapHooks) {
    const sea = h('div', { class: 'sea' });
    // Route en pointillés d'une île à l'autre, tracée derrière elles.
    sea.insertAdjacentHTML('afterbegin', '<svg class="route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="tall" d="M25 25 C45 8 60 40 75 27 S95 50 60 52 S5 55 25 76 S60 92 75 78"/><path class="long" d="M12 50 C22 20 30 80 38 50 S55 80 63 50 S80 20 88 50"/></svg>');
    for (const c of CONTINENTS) {
      const tag = h('span', { class: 'isle-tag' });
      const root = h('button', { class: 'isle', type: 'button', 'data-isle': c.id, 'data-land': c.id, click: () => { this.chosen = c.id; this.update(); replay(this.card.root, 'arrive'); } }, thumbs.image(`island:${c.id}`, 'isle-img'), h('span', { class: 'isle-label' }, h('b', {}, c.name), tag));
      this.isles.set(c.id, { root, tag });
      sea.append(root);
    }
    const c = this.card;
    c.go.append(c.label, c.price);
    c.go.addEventListener('click', () => this.act());
    c.root.append(c.name, c.rule, c.box, h('div', { class: 'bar gold' }, c.bar), c.go);
    this.closeButton.addEventListener('click', () => this.dialog.close());
    this.dialog = h('dialog', { class: 'map', 'aria-label': 'Carte du monde', tabindex: -1 }, h('div', { class: 'map-head' }, this.title, this.closeButton), sea, c.root);
    // Échap ou le geste retour ferment toujours une fenêtre : sans premier continent, la carte revient aussitôt.
    this.dialog.addEventListener('close', () => { this.dialog.remove(); if (this.game.state.settled) this.hooks.closed(); else this.open(); });
  }

  get shown(): boolean { return this.dialog.open; }
  open(): void {
    if (this.dialog.open) return;
    const next = CONTINENTS.find((c) => this.game.canOpenContinent(c.id));
    this.chosen = next?.id ?? this.game.state.continent;
    document.body.append(this.dialog);
    this.update();
    this.dialog.showModal();
    this.dialog.focus();
  }
  close(): void { if (this.dialog.open) this.dialog.close(); }

  private act(): void {
    const g = this.game, id = this.chosen, here = id === g.state.continent;
    if (here && g.state.settled) this.close();
    else if (g.boxOf(id) !== null) this.hooks.go(id);
    else if (g.canOpenContinent(id)) this.hooks.open(id);
    else { replay(this.card.go, 'nope'); this.hooks.denied(); }
  }

  update(): void {
    const g = this.game, s = g.state;
    setText(this.title, s.settled ? 'Carte du monde' : 'Où planter votre forêt\u00a0?');
    setHidden(this.closeButton, !s.settled);
    for (const c of CONTINENTS) {
      const el = this.isles.get(c.id)!, box = g.boxOf(c.id), here = s.settled && c.id === s.continent, ready = g.canOpenContinent(c.id);
      const text = !s.settled ? (c.id === s.continent ? 'Gratuit' : 'Plus tard') : here ? 'Vous êtes ici' : box !== null ? `+${formatRate(g.incomeOf(c.id))}/s` : c.soon ? 'Bientôt' : ready ? 'À ouvrir' : formatTidy(c.entry);
      setText(el.tag, text);
      setClass(el.root, 'here', here || (!s.settled && c.id === s.continent)); setClass(el.root, 'open', box !== null); setClass(el.root, 'ready', ready); setClass(el.root, 'soon', !!c.soon);
      setClass(el.root, 'on', c.id === this.chosen);
      el.root.setAttribute('aria-pressed', String(c.id === this.chosen));
    }
    this.describe();
  }

  private describe(): void {
    const g = this.game, s = g.state, c = this.card, d = continentDef(this.chosen), box = g.boxOf(d.id), here = d.id === s.continent;
    // La fiche prend les pièces du continent où elles se dépensent.
    c.root.dataset.land = box !== null || !d.from ? d.id : d.from;
    setText(c.name, d.name);
    setText(c.rule, `${d.text} ${d.rule}`);
    const lines = box === null || !s.settled ? '' : `Caisse : ${formatNumber(box)} ${d.money}, +${formatRate(g.incomeOf(d.id))}/s${here ? '' : ' au ralenti'}`;
    setText(c.box, lines); setHidden(c.box, !lines);
    const purse = d.from ? g.boxOf(d.from) : null, locked = box === null && !d.soon;
    setHidden(c.bar.parentElement!, !locked);
    if (locked) setVar(c.bar, '--k', String(Math.round(Math.min(1, (purse ?? 0) / d.entry) * 200) / 200));
    const ready = box !== null || g.canOpenContinent(d.id);
    setText(c.label, !s.settled && here ? "S'installer ici" : here ? 'Rester ici' : box !== null ? 'Y aller' : d.soon ? 'Bientôt' : 'Ouvrir');
    const price = locked ? formatTidy(d.entry) : '';
    if (c.price.dataset.v !== price) { c.price.dataset.v = price; c.price.replaceChildren(...(price ? [icon('coin'), price] : [])); }
    setClass(c.go, 'ready', ready);
    c.go.setAttribute('aria-disabled', String(!ready));
  }
}
