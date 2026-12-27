import { SAWMILL_STAGES, type StorageId } from '../config/balance';
import { sawmillStage, workshopDef } from '../core/economy';
import { formatNumber, formatRate, formatTidy } from '../core/format';
import type { Game } from '../core/game';
import type { BuildingId, World } from '../render/world';
import { h, replay, setClass, setHidden, setText, setVar } from './dom';
import { icon } from './icons';
import { workshopText } from './text';

const STOCKS = ['bois', 'planches'] as const;
const isStock = (id: BuildingId): id is StorageId => id === 'bois' || id === 'planches';
/** Durée d'affichage d'une bulle détaillée, en secondes. */
const OPEN_FOR = 8;
/** Distance entre la pointe d'une bulle de stock et son bord le plus proche, en pixels. */
const TIP = 24;
/** Un stock sorti de l'écran par le haut garde sa bulle au bord, jusqu'à cette distance en pixels. */
const STAY = 170;

interface Stock { root: HTMLButtonElement; amount: HTMLElement; bar: HTMLElement; width: number }

/** Bulles posées sur les bâtiments : les deux stocks en permanence, le reste quand on touche un bâtiment. */
export class Signs {
  readonly root = h('div', { class: 'signs' });
  /** Bas des éléments fixes du haut de l'écran : aucune bulle ne passe dessous. */
  top = 0;
  private stocks: Record<StorageId, Stock>;
  private info = { root: h('button', { class: 'sign callout', type: 'button', id: 'info', hidden: true }), title: h('b'), lines: [h('span'), h('span'), h('span')], more: h('span', { class: 'go' }, 'Améliorer') };
  private infoSize = { w: 220, h: 100 };
  private shown: { id: BuildingId; left: number } | null = null;

  /** `improve` ouvre la boutique sur la bonne ligne. */
  constructor(private game: Game, private world: World, private improve: (row: string) => void) {
    const stock = (id: StorageId): Stock => {
      const amount = h('b'), bar = h('i');
      const root = h('button', { class: 'sign stock', type: 'button', id: `stock-${id}`, click: () => this.show(id) },
        h('span', { class: 'pill' }, icon(id === 'bois' ? 'log' : 'plank'), h('span', { class: 'pill-text' }, amount, h('span', { class: 'bar' }, bar))));
      this.root.append(root);
      return { root, amount, bar, width: 100 };
    };
    this.stocks = { bois: stock('bois'), planches: stock('planches') };
    this.info.root.append(this.info.title, ...this.info.lines, this.info.more);
    this.info.root.addEventListener('click', () => { const id = this.shown?.id; this.hide(); if (id) this.improve(isStock(id) ? 'scierie' : id); });
    this.root.append(this.info.root);
  }

  show(id: BuildingId): void {
    this.shown = { id, left: OPEN_FOR };
    this.update();
    replay(this.info.root, 'arrive');
  }
  hide(): void { this.shown = null; }
  /** Secoue la bulle d'un stock plein. */
  shake(id: StorageId): void { replay(this.stocks[id].root.firstElementChild!, 'nope'); }

  /** Suit la caméra. Une bulle hors de la partie visible disparaît. */
  frame(dt: number): void {
    const st = this.world.stage;
    // `left` et `right` : place prise par la bulle de chaque côté de sa pointe.
    const put = (el: HTMLElement, id: BuildingId, left: number, right: number, height: number) => {
      const p = this.world.anchorScreen(id), { top } = this;
      const seen = !!p && p.x > -10 && p.x < st.width + 10 && p.y > top - STAY && p.y < st.height - st.insets.bottom + 12;
      setHidden(el, !seen);
      if (!seen) return false;
      setClass(el, 'away', p.y < top + height - 14);
      const x = Math.round(Math.min(st.width - right - 4, Math.max(left + 4, p.x)) - left);
      el.style.translate = `${x}px ${Math.round(Math.max(top + height, p.y) - height)}px`;
      // Bulle retenue par le bord de l'écran : sa pointe continue de montrer le bâtiment.
      setVar(el, '--tip', `${Math.round(Math.min(left + right - 22, Math.max(22, p.x - x)))}px`);
      return true;
    };
    // Le bois s'écarte à gauche, les planches à droite : la scie reste visible entre les deux.
    for (const id of STOCKS) {
      const el = this.stocks[id], far = el.width - TIP;
      if (this.shown?.id === id) setHidden(el.root, true);
      else if (id === 'bois') put(el.root, id, far, TIP, 48); else put(el.root, id, TIP, far, 48);
    }
    if (this.shown) {
      this.shown.left -= dt;
      if (this.shown.left <= 0 || !put(this.info.root, this.shown.id, this.infoSize.w / 2, this.infoSize.w / 2, this.infoSize.h)) this.hide();
    }
    if (!this.shown) setHidden(this.info.root, true);
  }

  update(): void {
    const g = this.game;
    for (const id of STOCKS) {
      const el = this.stocks[id], full = g.isFull(id), text = this.amount(id), short = this.short(id);
      if (el.amount.textContent !== short || !el.width) { setText(el.amount, short); el.width = el.root.offsetWidth; }
      setVar(el.bar, '--k', String(Math.round(Math.min(1, g.fill(id)) * 100) / 100));
      setClass(el.root, 'full', full); setClass(el.root, 'high', !full && g.fill(id) > 0.8);
      el.root.setAttribute('aria-label', `${id === 'bois' ? 'Bois' : 'Planches'} : ${text}${full ? ', plein' : ''}`);
    }
    if (this.shown) { this.describe(this.shown.id); this.infoSize = { w: this.info.root.offsetWidth || 220, h: this.info.root.offsetHeight + 10 || 100 }; }
  }

  private describe(id: BuildingId): void {
    const g = this.game, r = g.rates, level = g.state.producers.scierie;
    const write = (title: string, ...lines: string[]) => { setText(this.info.title, title); this.info.lines.forEach((el, i) => { setText(el, lines[i] ?? ''); setHidden(el, !lines[i]); }); };
    if (isStock(id)) {
      const wood = id === 'bois', { cut, sawn, sold } = g.flow;
      const flow = (v: number, sign: string, verb: string) => (v > 0.05 ? `${sign}${formatRate(v)}/s ${verb}` : '');
      const lines = wood ? [flow(cut, '+', 'coupés'), flow(sawn, '−', 'sciés')] : [flow(sawn * r.plankYield, '+', 'sciées'), flow(sold, '−', 'vendues')];
      write(`${wood ? 'Bois' : 'Planches'} : ${this.amount(id)}`, lines.filter(Boolean).join(', '),
        g.isFull(id) ? (wood ? 'Plein : la coupe attend.' : 'Plein : le sciage attend.') : '', level ? 'Améliorer la scierie agrandit les deux stocks.' : 'Une scierie agrandira les deux stocks.');
    } else if (id === 'scierie') {
      const stage = sawmillStage(level), next = SAWMILL_STAGES[stage];
      write(`Scierie niveau\u00a0${level}`, SAWMILL_STAGES[Math.max(0, stage - 1)]!.name, `${formatRate(r.saw)} bois sciés/s`, next ? `Au niveau ${next.level} : ${next.name.toLowerCase()}` : '');
    } else {
      const d = workshopDef(id), n = g.state.workshops[id];
      write(`${d.name} niveau\u00a0${n}`, workshopText(d, n), g.workshopIncome(id) > 0 ? `+${formatRate(g.workshopIncome(id))} pièces/s` : d.source === 'sciage' ? 'En pause : la scierie ne tourne pas.' : 'En pause : rien ne se vend.');
    }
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
