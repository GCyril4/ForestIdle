import { SAWMILL_STAGES, WORKSHOPS, type StationId, type StorageId } from '../config/balance';
import { operatorDef, producerCost, sawmillStage, workshopCost, workshopDef } from '../core/economy';
import { formatNumber, formatRate, formatRatio, formatTidy } from '../core/format';
import type { Game } from '../core/game';
import type { BuildingId, World } from '../render/world';
import { h, replay, setClass, setHidden, setText, setVar } from './dom';
import { icon } from './icons';
import { workshopText } from './text';

const STOCKS = ['bois', 'planches'] as const;
const STATIONS = ['scierie', 'camion'] as const;
const isStock = (id: BuildingId): id is StorageId => id === 'bois' || id === 'planches';
export const isStation = (id: BuildingId): id is StationId => id === 'scierie' || id === 'camion';
/** Durée d'affichage d'une fiche, en secondes. */
const OPEN_FOR = 10;
/** Distance entre la pointe d'une bulle de stock et son bord le plus proche, en pixels. */
const TIP = 24;
/** Un stock sorti de l'écran par le haut garde sa bulle au bord, jusqu'à cette distance en pixels. */
const STAY = 170;

interface Stock { root: HTMLButtonElement; amount: HTMLElement; bar: HTMLElement; width: number }
/** Poste de travail : un gros bouton rond tant qu'il est à la main, puis une plaque avec son niveau. */
interface Post { root: HTMLElement; act: HTMLButtonElement; hire: HTMLButtonElement; tag: HTMLButtonElement; level: HTMLElement; w: number; h: number }
interface Offer { label: string; cost: number | null; run: () => boolean }
interface Card { title: string; lines: string[]; offer: Offer }

export interface SignHooks { work: (id: StationId) => void; hire: (id: StationId) => void; denied: () => void }

/** Tout ce qui est posé sur la scène : les postes à faire tourner, les deux stocks et la fiche du bâtiment touché. */
export class Signs {
  readonly root = h('div', { class: 'signs' });
  /** Bas des éléments fixes du haut de l'écran : aucune bulle ne passe dessous. */
  top = 0;
  private stocks: Record<StorageId, Stock>;
  private posts: Record<StationId, Post>;
  private lot = { root: h('button', { class: 'sign lot', type: 'button', id: 'lot', hidden: true }), price: h('b'), id: null as BuildingId | null };
  private card = { root: h('div', { class: 'sign callout', id: 'info', role: 'group', hidden: true }), title: h('b'), lines: [h('span'), h('span'), h('span')], buy: h('button', { class: 'go', type: 'button', id: 'info-buy' }), label: h('span'), price: h('span', { class: 'cost' }) };
  private cardSize = { w: 220, h: 100 };
  private offer: Offer | null = null;
  private shown: { id: BuildingId; left: number } | null = null;

  constructor(private game: Game, private world: World, private hooks: SignHooks) {
    const stock = (id: StorageId): Stock => {
      const amount = h('b'), bar = h('i');
      const root = h('button', { class: 'sign stock', type: 'button', id: `stock-${id}`, click: () => this.show(id) },
        h('span', { class: 'pill' }, icon(id === 'bois' ? 'log' : 'plank'), h('span', { class: 'pill-text' }, amount, h('span', { class: 'bar' }, bar))));
      this.root.append(root);
      return { root, amount, bar, width: 100 };
    };
    this.stocks = { bois: stock('bois'), planches: stock('planches') };
    const post = (id: StationId): Post => {
      const level = h('b'), def = operatorDef(id);
      const hire = h('button', { class: 'hire', type: 'button', id: `hire-${id}`, 'aria-label': `Affecter : ${def.name.toLowerCase()}, ${def.cost} pièces`, click: () => hooks.hire(id) }, icon('team'), h('span', {}, 'Opérateur'), h('span', { class: 'cost' }, icon('coin'), formatTidy(def.cost)));
      const act = h('button', { class: 'act', type: 'button', id: `work-${id}`, 'aria-label': id === 'scierie' ? 'Scier le bois' : 'Envoyer le camion', click: () => hooks.work(id) }, icon(id === 'scierie' ? 'saw' : 'truck'));
      const tag = h('button', { class: 'tag', type: 'button', id: `tag-${id}`, click: () => this.show(id) }, h('span', {}, level, h('i', { class: 'up' })));
      const root = h('div', { class: 'sign post' }, hire, act, tag);
      this.root.append(root);
      return { root, act, hire, tag, level, w: 62, h: 74 };
    };
    this.posts = { scierie: post('scierie'), camion: post('camion') };
    this.lot.root.append(h('span', {}, icon('coin'), this.lot.price));
    this.lot.root.addEventListener('click', () => { if (this.lot.id) this.show(this.lot.id); });
    this.card.buy.append(this.card.label, this.card.price);
    this.card.root.append(this.card.title, ...this.card.lines, this.card.buy);
    this.card.buy.addEventListener('click', () => {
      if (!this.shown || !this.offer) return;
      this.shown.left = OPEN_FOR;
      if (this.offer.cost !== null && this.offer.run()) this.update();
      else { replay(this.card.buy, 'nope'); this.hooks.denied(); }
    });
    this.root.append(this.lot.root, this.card.root);
  }

  show(id: BuildingId): void {
    this.shown = { id, left: OPEN_FOR };
    this.update();
    replay(this.card.root, 'arrive');
  }
  hide(): void { this.shown = null; }
  /** Secoue la bulle d'un stock plein ou vide. */
  shake(id: StorageId): void { replay(this.stocks[id].root.firstElementChild!, 'nope'); }
  refuse(id: StationId): void { replay(this.posts[id].act, 'nope'); }

  /** Suit la caméra. Une bulle hors de la partie visible disparaît. */
  frame(dt: number): void {
    const st = this.world.stage, s = this.game.state;
    // `left` et `right` : place prise par la bulle de chaque côté de sa pointe. `foot` : posée sous l'objet.
    const put = (el: HTMLElement, id: BuildingId, left: number, right: number, height: number, foot = false) => {
      const p = this.world.anchorScreen(id, foot), { top } = this;
      const seen = !!p && p.x > -10 && p.x < st.width + 10 && p.y > top - STAY && p.y < st.height - st.insets.bottom + 12;
      setHidden(el, !seen);
      if (!seen) return false;
      setClass(el, 'away', foot || p.y < top + height - 14);
      const x = Math.round(Math.min(st.width - right - 4, Math.max(left + 4, p.x)) - left);
      el.style.translate = `${x}px ${Math.round(Math.max(top + height, p.y + (foot ? height : 0)) - height)}px`;
      // Bulle retenue par le bord de l'écran : sa pointe continue de montrer le bâtiment.
      setVar(el, '--tip', `${Math.round(Math.min(left + right - 22, Math.max(22, p.x - x)))}px`);
      return true;
    };
    for (const id of STATIONS) {
      const el = this.posts[id], auto = s.operators[id];
      if (this.shown?.id === id) { setHidden(el.root, true); continue; }
      put(el.root, id, el.w / 2, el.w / 2, el.h, auto);
      if (!auto) setVar(el.act, '--k', String(Math.round((this.game.progress(id) ?? 0) * 100) / 100));
    }
    // Le bois s'écarte à gauche, les planches à droite : la scie reste visible entre les deux.
    // Tant que le camion attend le joueur, les planches passent sous leur tas pour lui laisser la place.
    for (const id of STOCKS) {
      const el = this.stocks[id], far = el.width - TIP, foot = id === 'planches' && !s.operators.camion;
      if (this.shown?.id === id) setHidden(el.root, true);
      else if (id === 'bois' || foot) put(el.root, id, far, TIP, 48, foot); else put(el.root, id, TIP, far, 48);
    }
    // Boutique ouverte : la scène visible est trop petite pour les terrains à bâtir.
    if (this.lot.id && this.lot.id !== this.shown?.id && st.insets.bottom < st.height * 0.35) put(this.lot.root, this.lot.id, 36, 36, 44); else setHidden(this.lot.root, true);
    if (this.shown) {
      this.shown.left -= dt;
      if (this.shown.left <= 0 || !put(this.card.root, this.shown.id, this.cardSize.w / 2, this.cardSize.w / 2, this.cardSize.h)) this.hide();
    }
    if (!this.shown) setHidden(this.card.root, true);
  }

  update(): void {
    const g = this.game, s = g.state;
    for (const id of STOCKS) {
      const el = this.stocks[id], full = g.isFull(id), text = this.amount(id), short = this.short(id);
      if (el.amount.textContent !== short || !el.width) { setText(el.amount, short); el.width = el.root.offsetWidth; }
      setVar(el.bar, '--k', String(Math.round(Math.min(1, g.fill(id)) * 100) / 100));
      setClass(el.root, 'full', full); setClass(el.root, 'high', !full && g.fill(id) > 0.8);
      el.root.setAttribute('aria-label', `${id === 'bois' ? 'Bois' : 'Planches'} : ${text}${full ? ', plein' : ''}`);
    }
    for (const id of STATIONS) {
      const el = this.posts[id], auto = s.operators[id], n = s.producers[id];
      // Un opérateur à la fois : celui de la scierie d'abord, puis celui du quai.
      const tried = id === 'scierie' ? s.stats.planksAllTime > 0 : s.stats.soldAllTime > 0 && s.operators.scierie;
      setHidden(el.act, auto); setHidden(el.hire, auto || !tried); setHidden(el.tag, !auto);
      setClass(el.act, 'ready', g.canWork(id)); setClass(el.act, 'busy', g.progress(id) !== null);
      setClass(el.hire, 'ready', s.coins >= operatorDef(id).cost);
      setText(el.level, id === 'scierie' ? `Niv. ${n}` : `${n} camion${n > 1 ? 's' : ''}`);
      setClass(el.tag, 'ready', s.coins >= producerCost(id, n, 1));
      el.tag.setAttribute('aria-label', id === 'scierie' ? `Scierie niveau ${n}` : `Quai : ${n} camion${n > 1 ? 's' : ''}`);
      if (!el.root.hidden) { el.w = el.root.offsetWidth; el.h = el.root.offsetHeight; }
    }
    // Un seul prix à la fois sur les terrains à bâtir : le moins cher, quand il devient abordable.
    const next = WORKSHOPS.filter((w) => !s.workshops[w.id] && g.canOpen(w.id)).sort((a, b) => a.cost - b.cost)[0];
    this.lot.id = next && s.coins >= next.cost * 0.4 ? next.id : null;
    if (this.lot.id && next) {
      setText(this.lot.price, formatTidy(next.cost));
      setClass(this.lot.root, 'ready', s.coins >= next.cost);
      this.lot.root.setAttribute('aria-label', `Terrain libre : ${next.name.toLowerCase()}, ${formatTidy(next.cost)} pièces`);
    }
    if (this.shown) {
      this.write(this.describe(this.shown.id));
      this.cardSize = { w: this.card.root.offsetWidth || 220, h: this.card.root.offsetHeight + 10 || 100 };
    }
  }

  private write(c: Card): void {
    setText(this.card.title, c.title);
    const lines = c.lines.filter(Boolean);
    this.card.lines.forEach((el, i) => { setText(el, lines[i] ?? ''); setHidden(el, !lines[i]); });
    this.offer = c.offer;
    const { cost } = c.offer, price = cost === null ? '' : formatTidy(cost);
    setText(this.card.label, c.offer.label);
    if (this.card.price.dataset.v !== price) { this.card.price.dataset.v = price; this.card.price.replaceChildren(...(price ? [icon('coin'), price] : [])); }
    setClass(this.card.buy, 'ready', cost !== null && this.game.state.coins >= cost);
    this.card.buy.setAttribute('aria-disabled', String(cost === null || this.game.state.coins < cost));
  }

  private describe(id: BuildingId): Card {
    const g = this.game, s = g.state, r = g.rates, level = s.producers.scierie;
    const mill: Offer = { label: 'Améliorer la scierie', cost: producerCost('scierie', level, 1), run: () => g.buyProducer('scierie') };
    if (isStock(id)) {
      const wood = id === 'bois', { cut, sawn, sold } = g.flow;
      const flow = (v: number, sign: string, verb: string) => (v > 0.05 ? `${sign}${formatRate(v)}/s ${verb}` : '');
      const lines = wood ? [flow(cut, '+', 'coupés'), flow(sawn, '−', 'sciés')] : [flow(sawn * r.plankYield, '+', 'sciées'), flow(sold, '−', 'vendues')];
      return { title: `${wood ? 'Bois' : 'Planches'} : ${this.amount(id)}`, offer: mill, lines: [lines.filter(Boolean).join(', '),
        g.isFull(id) ? (wood ? 'Plein : la coupe attend.' : 'Plein : le sciage attend.') : '', 'Chaque niveau de la scierie agrandit les deux stocks.'] };
    }
    if (isStation(id) && !s.operators[id]) {
      const d = operatorDef(id);
      return { title: id === 'scierie' ? 'Scierie' : 'Quai de chargement', lines: [d.text], offer: { label: 'Affecter', cost: d.cost, run: () => g.hireOperator(id) } };
    }
    if (id === 'scierie') {
      const stage = sawmillStage(level), next = SAWMILL_STAGES[stage];
      return { title: `Scierie niveau\u00a0${level}`, lines: [`Scie jusqu'à ${formatRate(r.saw)} bois/s.`, `1 bois donne ${formatRatio(r.plankYield)} planche${r.plankYield >= 2 ? 's' : ''}.`, next ? `Niveau ${next.level} : ${next.name.toLowerCase()}` : ''], offer: { ...mill, label: 'Améliorer' } };
    }
    if (id === 'camion') {
      const n = s.producers.camion;
      return { title: `Quai : ${n} camion${n > 1 ? 's' : ''}`, lines: [`Livre jusqu'à ${formatRate(r.sell)} planches/s.`, `1 planche rapporte ${formatRatio(r.salePrice)} pièces.`], offer: { label: 'Ajouter un camion', cost: producerCost('camion', n, 1), run: () => g.buyProducer('camion') } };
    }
    const d = workshopDef(id), n = s.workshops[id], cost = workshopCost(id, n), run = () => g.buyWorkshop(id);
    if (!n) return { title: `Terrain libre : ${d.name.toLowerCase()}`, lines: [d.text, workshopText(d, 1)], offer: { label: 'Ouvrir', cost, run } };
    return { title: `${d.name} niveau\u00a0${n}`, offer: { label: cost === null ? 'Niveau maximum' : 'Agrandir', cost, run }, lines: [workshopText(d, n),
      g.workshopIncome(id) > 0 ? `+${formatRate(g.workshopIncome(id))} pièces/s` : d.source === 'sciage' ? 'En pause : la scierie ne tourne pas.' : 'En pause : rien ne se vend.'] };
  }

  /** Dans la bulle permanente : le maximum tant qu'il tient en trois chiffres, ensuite la jauge suffit. */
  private short(id: StorageId): string {
    const s = this.game.state, r = this.game.rates, room = id === 'bois' ? r.woodCap : r.plankCap;
    return room < 1000 ? this.amount(id) : formatNumber(id === 'bois' ? s.wood : s.planks);
  }
  private amount(id: StorageId): string {
    const s = this.game.state, r = this.game.rates, [has, room] = id === 'bois' ? [s.wood, r.woodCap] : [s.planks, r.plankCap];
    return `${this.game.isFull(id) ? formatTidy(Math.max(has, room)) : formatNumber(has)} / ${formatTidy(room)}`;
  }
}
