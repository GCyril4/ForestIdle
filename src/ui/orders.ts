import { CLIENTS, ORDERS, type ProductId } from '../config/balance';
import { formatDuration, formatNumber, formatTidy } from '../core/format';
import type { Game } from '../core/game';
import { ordersOpen, productRate } from '../core/orders';
import type { Order, Reward } from '../core/state';
import type { Thumbs } from '../render/thumbs';
import { h, replay, setClass, setHidden, setText, setVar } from './dom';
import { icon } from './icons';
import { productText } from './text';

const client = (o: Order) => CLIENTS.find((c) => c.id === o.client)!;

/** Onglet Commandes : la commande en cours, puis les clients qui attendent une réponse. */
export class OrdersPanel {
  readonly root: HTMLElement;
  private hint = h('p', { class: 'hint' });
  private current = { root: h('div', { class: 'card order-now' }), tile: h('div', { class: 'tile' }), title: h('strong'), line: h('span', { class: 'line' }), sub: h('span', { class: 'sub' }), prize: h('span', { class: 'prize' }), bar: h('i'), pay: h('button', { class: 'big gold', type: 'button', id: 'order-pay' }, 'Livrer'), drop: h('button', { class: 'big plain ready', type: 'button', id: 'order-drop' }, 'Rendre') };
  private title = h('h3');
  private list = h('div', { class: 'list' });
  private key = '';

  constructor(private game: Game, private thumbs: Thumbs, private denied: () => void) {
    const c = this.current;
    c.root.append(h('div', { class: 'order-head' }, c.tile, h('div', { class: 'info' }, c.title, c.line, c.sub)), h('div', { class: 'bar gold' }, c.bar), c.prize, h('div', { class: 'pair' }, c.drop, c.pay));
    c.pay.addEventListener('click', () => { if (!game.payOrder()) { replay(c.pay, 'nope'); this.denied(); } this.update(); });
    c.drop.addEventListener('click', () => { game.dropOrder(); this.update(); });
    this.root = h('div', {}, this.hint, c.root, this.title, this.list);
  }

  private picture(id: ProductId): HTMLElement { return id === 'planches' ? icon('plank') : this.thumbs.image(`workshop:${id}`); }
  private prize(r: Reward): (Node | string)[] {
    if (r.type === 'coins') return [icon('coin'), `+${formatTidy(r.value)}`];
    if (r.type === 'seeds') return [icon('seed'), `+${formatNumber(r.value)} graine${r.value > 1 ? 's' : ''} d'or`];
    return [icon('team'), `Équipe ×2 pendant ${formatDuration(r.value * this.game.rates.bonusDuration)}`];
  }
  /** Temps qu'il faudrait au village, à sa vitesse du moment. */
  private time(o: Order): string {
    const rate = productRate(this.game.state, this.game.rates, o.product);
    return rate > 0 ? `Environ ${formatDuration(Math.max(1, Math.ceil((o.amount - o.done) / rate)))}` : 'En attente : ce produit ne sort plus.';
  }

  private card(o: Order, index: number): HTMLElement {
    const time = h('span', { class: 'sub' }, this.time(o));
    return h('div', { class: 'row order' }, h('div', { class: 'tile' }, this.picture(o.product)),
      h('div', { class: 'info' }, h('div', { class: 'name' }, h('strong', {}, client(o).name), h('span', { class: 'badge' }, ORDERS.sizes[o.size]!.name)), h('span', { class: 'line' }, productText(o.product, o.amount)), h('span', { class: 'prize' }, ...this.prize(o.reward)), time),
      h('button', { class: 'buy go', type: 'button', 'data-order': index, click: () => { this.game.acceptOrder(index); this.update(); this.root.parentElement?.scrollTo({ top: 0 }); } }, this.game.state.orders.active ? 'Changer' : 'Accepter'));
  }

  update(): void {
    const g = this.game, s = g.state, { active, offers, timer } = s.orders, open = ordersOpen(s) || !!active, c = this.current;
    setText(this.hint, !open ? 'Les clients viendront quand vous aurez deux camions.' : active ? '' : offers.length ? 'Choisissez un client. La commande se remplit toute seule, pendant que le village travaille.' : `De nouveaux clients arrivent dans ${formatDuration(Math.max(1, Math.ceil(timer)))}.`);
    setHidden(this.hint, !this.hint.textContent);
    setHidden(c.root, !active);
    if (active) {
      const done = active.done >= active.amount;
      setText(c.title, client(active).name);
      setText(c.line, done ? client(active).thanks : `${formatNumber(Math.floor(active.done))} sur ${productText(active.product, active.amount)}`);
      setText(c.sub, done ? '' : this.time(active));
      setVar(c.bar, '--k', String(Math.round((active.done / active.amount) * 200) / 200));
      setClass(c.pay, 'ready', done); setClass(c.root, 'done', done); setHidden(c.drop, done);
      c.pay.setAttribute('aria-disabled', String(!done));
    }
    setText(this.title, active ? 'Autres clients' : 'Clients');
    setHidden(this.title, !offers.length);
    const key = JSON.stringify([active?.client, active?.amount, offers.map((o) => [o.client, o.amount, o.reward]), s.continent]);
    if (key === this.key) return;
    this.key = key;
    if (active) { c.tile.replaceChildren(this.picture(active.product)); c.prize.replaceChildren('Prime : ', ...this.prize(active.reward)); }
    this.list.replaceChildren(...offers.map((o, i) => this.card(o, i)));
  }
}
