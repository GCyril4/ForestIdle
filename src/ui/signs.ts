import { SAWMILL_STAGES, WORKSHOPS, type StationId, type StorageId } from '../config/balance';
import { nextMilestone, operatorCost, operatorDef, producerCost, sawmillStage, workshopCost, workshopDef } from '../core/economy';
import { formatNumber, formatRate, formatRatio, formatTidy } from '../core/format';
import type { Game } from '../core/game';
import type { BuildingId, World } from '../render/world';
import { h, replay, setClass, setHidden, setText, setVar } from './dom';
import { icon, type IconName } from './icons';
import { tried, workshopText } from './text';

const STOCKS = ['bois', 'humides', 'planches'] as const;
/** Dans l'ordre de la chaîne : les opérateurs se proposent un par un, dans cet ordre. */
const STATIONS = ['scierie', 'etuve', 'camion'] as const;
const isStock = (id: BuildingId): id is StorageId => (STOCKS as readonly string[]).includes(id);
export const isStation = (id: BuildingId): id is StationId => (STATIONS as readonly string[]).includes(id);
const STOCK_NAME: Record<StorageId, string> = { bois: 'Bois', humides: 'Planches humides', planches: 'Planches' };
const STATION_LOOK: Record<StationId, { icon: IconName; act: string }> = { scierie: { icon: 'saw', act: 'Scier le bois' }, etuve: { icon: 'fire', act: 'Lancer une fournée au séchoir' }, camion: { icon: 'truck', act: 'Envoyer le camion' } };
/** Durée d'affichage d'une fiche, en secondes. */
const OPEN_FOR = 10;
/** Distance entre la pointe d'une bulle de stock et son bord le plus proche, en pixels. */
const TIP = 24;
/** Un stock sorti de l'écran par le haut garde sa bulle au bord, jusqu'à cette distance en pixels. */
const STAY = 170;

interface Stock { root: HTMLButtonElement; amount: HTMLElement; bar: HTMLElement; width: number }
/** Poste de travail : un gros bouton rond tant qu'il est à la main, puis une plaque avec son niveau. */
interface Post { root: HTMLElement; act: HTMLButtonElement; hire: HTMLButtonElement; price: HTMLElement; tag: HTMLButtonElement; level: HTMLElement; w: number; h: number }
interface Offer { label: string; cost: number | null; run: () => boolean }
interface Card { title: string; lines: string[]; offer: Offer }

export interface SignHooks { work: (id: StationId) => void; hire: (id: StationId) => void; denied: () => void }

/** Tout ce qui est posé sur la scène : les postes à faire tourner, les stocks et la fiche du bâtiment touché. */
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
        h('span', { class: 'pill' }, icon(id === 'bois' ? 'log' : id === 'humides' ? 'wet' : 'plank'), h('span', { class: 'pill-text' }, amount, h('span', { class: 'bar' }, bar))));
      this.root.append(root);
      return { root, amount, bar, width: 100 };
    };
    this.stocks = { bois: stock('bois'), humides: stock('humides'), planches: stock('planches') };
    const post = (id: StationId): Post => {
      const level = h('b'), price = h('span'), look = STATION_LOOK[id];
      const hire = h('button', { class: 'hire', type: 'button', id: `hire-${id}`, click: () => hooks.hire(id) }, icon('team'), h('span', {}, 'Opérateur'), h('span', { class: 'cost' }, icon('coin'), price));
      const act = h('button', { class: 'act', type: 'button', id: `work-${id}`, 'aria-label': look.act, click: () => hooks.work(id) }, icon(look.icon));
      const tag = h('button', { class: 'tag', type: 'button', id: `tag-${id}`, click: () => this.show(id) }, h('span', {}, level, h('i', { class: 'up' })));
      const root = h('div', { class: 'sign post' }, hire, act, tag);
      this.root.append(root);
      return { root, act, hire, price, tag, level, w: 62, h: 74 };
    };
    this.posts = { scierie: post('scierie'), etuve: post('etuve'), camion: post('camion') };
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
    const wet = this.stocks.humides;
    // Les planches humides ne se montrent que si elles comptent : à la main, ou quand elles s'accumulent.
    if (!this.game.rates.drying || this.shown?.id === 'humides' || !(this.game.isFull('humides') || this.game.fill('humides') > 0.6 || (s.wet >= 1 && !s.operators.etuve))) setHidden(wet.root, true);
    else put(wet.root, 'humides', wet.width / 2, wet.width / 2, 48, true);
    // Le bois s'écarte à gauche, les planches à droite : la scie reste visible entre les deux.
    // Tant que le camion attend le joueur, les planches passent sous leur tas pour lui laisser la place.
    for (const id of ['bois', 'planches'] as const) {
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
      el.root.setAttribute('aria-label', `${STOCK_NAME[id]} : ${text}${full ? ', plein' : ''}`);
    }
    for (const id of STATIONS) {
      const el = this.posts[id], auto = s.operators[id], n = s.producers[id];
      const present = id !== 'etuve' || g.rates.drying;
      // Un opérateur à la fois, dans l'ordre de la chaîne.
      const turn = STATIONS.slice(0, STATIONS.indexOf(id)).every((x) => s.operators[x] || (x === 'etuve' && !g.rates.drying)), wage = operatorCost(s, id);
      setHidden(el.act, auto); setHidden(el.hire, auto || !present || !turn || !tried(s, id)); setHidden(el.tag, !auto);
      setText(el.price, formatTidy(wage));
      el.hire.setAttribute('aria-label', `Affecter : ${operatorDef(id).name.toLowerCase()}, ${formatTidy(wage)} pièces`);
      setClass(el.act, 'ready', g.canWork(id)); setClass(el.act, 'busy', g.progress(id) !== null);
      setClass(el.hire, 'ready', s.coins >= wage);
      setText(el.level, id === 'camion' ? `${n} camion${n > 1 ? 's' : ''}` : `Niv. ${n}`);
      setClass(el.tag, 'ready', s.coins >= producerCost(s, id));
      el.tag.setAttribute('aria-label', id === 'camion' ? `Quai : ${n} camion${n > 1 ? 's' : ''}` : `${id === 'etuve' ? 'Séchoir' : 'Scierie'} niveau ${n}`);
      if (!el.root.hidden) { el.w = el.root.offsetWidth; el.h = el.root.offsetHeight; }
    }
    // Un seul prix à la fois sur les terrains à bâtir : le moins cher, quand il devient abordable.
    const next = WORKSHOPS.filter((w) => !s.workshops[w.id] && g.canOpen(w.id)).sort((a, b) => a.cost - b.cost)[0], price = next ? workshopCost(s, next.id)! : 0;
    this.lot.id = next && s.coins >= price * 0.4 ? next.id : null;
    if (this.lot.id && next) {
      setText(this.lot.price, formatTidy(price));
      setClass(this.lot.root, 'ready', s.coins >= price);
      this.lot.root.setAttribute('aria-label', `Terrain libre : ${next.name.toLowerCase()}, ${formatTidy(price)} pièces`);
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
    const mill: Offer = { label: 'Améliorer la scierie', cost: producerCost(s, 'scierie'), run: () => g.buyProducer('scierie') };
    if (isStock(id)) {
      const wood = id === 'bois', { cut, sawn, dried, sold } = g.flow, wet = id === 'humides';
      const flow = (v: number, sign: string, verb: string) => (v > 0.05 ? `${sign}${formatRate(v)}/s ${verb}` : '');
      const lines = wood ? [flow(cut, '+', 'coupés'), flow(sawn, '−', 'sciés')] : wet ? [flow(sawn * r.plankYield, '+', 'sciées'), flow(dried, '−', 'séchées')] : [flow(r.drying ? dried : sawn * r.plankYield, '+', r.drying ? 'séchées' : 'sciées'), flow(sold, '−', 'vendues')];
      return { title: `${STOCK_NAME[id]} : ${this.amount(id)}`, offer: wet ? { label: 'Améliorer le séchoir', cost: producerCost(s, 'etuve'), run: () => g.buyProducer('etuve') } : mill, lines: [lines.filter(Boolean).join(', '),
        g.isFull(id) ? (wood ? 'Plein : la coupe attend.' : r.drying && !wet ? 'Plein : le séchage attend.' : 'Plein : le sciage attend.') : '', `Chaque niveau de la scierie agrandit ${r.drying ? 'tous les' : 'les deux'} stocks.`] };
    }
    if (isStation(id) && !s.operators[id]) {
      const d = operatorDef(id);
      return { title: id === 'scierie' ? 'Scierie' : id === 'etuve' ? 'Séchoir' : 'Quai de chargement', lines: [d.text], offer: { label: 'Affecter', cost: operatorCost(s, id), run: () => g.hireOperator(id) } };
    }
    if (id === 'scierie') {
      const stage = sawmillStage(level), next = SAWMILL_STAGES[stage];
      return { title: `Scierie niveau\u00a0${level}`, lines: [`Scie jusqu'à ${formatRate(r.saw)} bois/s.`, `1 bois donne ${formatRatio(r.plankYield)} planche${r.plankYield >= 2 ? 's' : ''}.`, next ? `Niveau ${next.level} : ${next.name.toLowerCase()}` : ''], offer: { ...mill, label: 'Améliorer' } };
    }
    if (id === 'etuve') {
      const n = s.producers.etuve, next = nextMilestone(n);
      return { title: `Séchoir niveau\u00a0${n}`, lines: [`Sèche jusqu'à ${formatRate(r.dry)} planches/s.`, 'Une planche humide ne se vend pas.', next ? `Vitesse ×2 au niveau ${next}` : ''], offer: { label: 'Améliorer', cost: producerCost(s, 'etuve'), run: () => g.buyProducer('etuve') } };
    }
    if (id === 'camion') {
      const n = s.producers.camion;
      return { title: `Quai : ${n} camion${n > 1 ? 's' : ''}`, lines: [`Livre jusqu'à ${formatRate(r.sell)} planches/s.`, `1 planche vaut ${formatRatio(r.plankPrice)} pièces.`], offer: { label: 'Ajouter un camion', cost: producerCost(s, 'camion'), run: () => g.buyProducer('camion') } };
    }
    const d = workshopDef(id), n = s.workshops[id], cost = workshopCost(s, id), run = () => g.buyWorkshop(id);
    if (!n) return { title: `Terrain libre : ${d.name.toLowerCase()}`, lines: [d.text, workshopText(d, 1)], offer: { label: 'Ouvrir', cost, run } };
    return { title: `${d.name} niveau\u00a0${n}`, offer: { label: cost === null ? 'Niveau maximum' : 'Agrandir', cost, run }, lines: [workshopText(d, n),
      g.workshopIncome(id) > 0 ? `+${formatRate(g.workshopIncome(id))} pièces/s` : d.source === 'sciage' ? 'En pause : la scierie ne tourne pas.' : 'En pause : rien ne se vend.'] };
  }

  /** Contenu et place d'un stock. */
  private level(id: StorageId): [has: number, room: number] {
    const s = this.game.state, r = this.game.rates;
    return id === 'bois' ? [s.wood, r.woodCap] : id === 'humides' ? [s.wet, r.wetCap] : [s.planks, r.plankCap];
  }
  /** Dans la bulle permanente : le maximum tant qu'il tient en trois chiffres, ensuite la jauge suffit. */
  private short(id: StorageId): string {
    const [has, room] = this.level(id);
    return room < 1000 ? this.amount(id) : formatNumber(has);
  }
  private amount(id: StorageId): string {
    const [has, room] = this.level(id);
    return `${this.game.isFull(id) ? formatTidy(Math.max(has, room)) : formatNumber(has)} / ${formatTidy(room)}`;
  }
}
