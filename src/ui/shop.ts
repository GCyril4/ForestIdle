import {
  ACHIEVEMENTS, ACHIEVEMENT_BONUS, AXES, MILESTONES, NURSERY, PERKS, PRESTIGE, PRODUCERS, STORAGE, STORAGES, UPGRADES, ZONES, type PerkId, type ProducerId, type StorageId, type ZoneId,
} from '../config/balance';
import {
  bottleneck, bulkAffordable, coinsForSeeds, isMet, maxAffordable, nextMilestone, nextZone, nurseryCost, perkCost, producerCost, seedMultiplier, speciesOf, statValue, storageCost, zoneCost,
} from '../core/economy';
import { formatDuration, formatNumber, formatPercent, formatRate, formatTidy } from '../core/format';
import type { Game } from '../core/game';
import type { Thumbs } from '../render/thumbs';
import { h, replay, setClass, setHidden, setText, setVar } from './dom';
import { icon, type IconName } from './icons';
import { achievementText, effectText, goalValue, requirementText, STAGE_UNIT } from './text';

export type TabId = 'equipe' | 'outils' | 'foret' | 'succes';
export const TABS: readonly { id: TabId; name: string; icon: IconName; title: string }[] = [
  { id: 'equipe', name: 'Équipe', icon: 'team', title: 'Équipe' },
  { id: 'outils', name: 'Outils', icon: 'axe', title: 'Outils et améliorations' },
  { id: 'foret', name: 'Forêt', icon: 'forest', title: 'Forêt' },
  { id: 'succes', name: 'Succès', icon: 'trophy', title: 'Succès' },
];

export interface ShopHooks { denied: () => void; prestige: () => void; focusZone: (id: ZoneId) => void }

interface Row { root: HTMLElement; title: HTMLElement; badge: HTMLElement; line: HTMLElement; sub: HTMLElement; bar: HTMLElement; button: HTMLButtonElement; cost: HTMLElement; note: HTMLElement; img: HTMLImageElement }
type Amount = 1 | 10 | 'max';

/** Contenu des quatre panneaux. Construit une fois, puis mis à jour sur place. */
export class Shop {
  readonly panels: Record<TabId, HTMLElement>;
  private amount: Amount = 1;
  private producers = new Map<ProducerId, Row>();
  private storages = new Map<StorageId, Row>();
  private axe: Row;
  private upgrades = new Map<string, Row>();
  private owned = h('div', { class: 'owned' });
  private ownedTitle = h('h3', {}, 'Déjà installées');
  private ownedKey = '';
  private nextUpgrades = h('div', { class: 'locked-list' });
  private nextKey = '';
  private emptyUpgrades = h('p', { class: 'hint' });
  private zones = new Map<ZoneId, Row>();
  private nursery: Row;
  private prestige!: { card: HTMLElement; text: HTMLElement; bar: HTMLElement; gain: HTMLElement; button: HTMLButtonElement; seeds: HTMLElement };
  private perks = new Map<PerkId, Row>();
  private perkBox!: HTMLElement;
  private achievements = new Map<string, { root: HTMLElement; bar: HTMLElement; value: HTMLElement }>();
  private achievementTitle = h('h3');
  private stats = new Map<string, HTMLElement>();
  private chain!: { root: HTMLElement; parts: Record<'bois' | 'planches' | 'vente', HTMLElement>; tip: HTMLElement };
  private amountButtons: HTMLButtonElement[] = [];

  constructor(private game: Game, private thumbs: Thumbs, private hooks: ShopHooks) {
    this.axe = this.row('axe:1', () => this.attempt(this.axe, () => game.buyAxe()));
    this.nursery = this.row('nursery:7', () => this.attempt(this.nursery, () => game.buyNursery()));
    this.panels = { equipe: this.buildTeam(), outils: this.buildTools(), foret: this.buildForest(), succes: this.buildTrophies() };
  }

  /* --------------------------------------------------------- Construction */

  private row(thumb: string, onBuy: () => void): Row {
    const title = h('strong'), badge = h('span', { class: 'badge' }), line = h('span', { class: 'line' }), sub = h('span', { class: 'sub' }), bar = h('i');
    const cost = h('span', { class: 'cost' }), note = h('small');
    const button = h('button', { class: 'buy', type: 'button', click: onBuy }, note, cost);
    const img = this.thumbs.image(thumb);
    const root = h('div', { class: 'row' }, h('div', { class: 'tile' }, img), h('div', { class: 'info' }, h('div', { class: 'name' }, title, badge), line, sub, h('div', { class: 'bar' }, bar)), button);
    return { root, title, badge, line, sub, bar, button, cost, note, img };
  }

  private attempt(row: Row, buy: () => boolean): void {
    if (buy()) replay(row.root, 'bought');
    else { replay(row.button, 'nope'); this.hooks.denied(); }
  }

  private buildTeam(): HTMLElement {
    const seg = h('div', { class: 'segmented', role: 'group', 'aria-label': 'Quantité achetée' });
    for (const a of [1, 10, 'max'] as const) {
      const b = h('button', { type: 'button', click: () => { this.amount = a; this.update('equipe'); } }, a === 'max' ? 'Max' : `×${a}`);
      this.amountButtons.push(b);
      seg.append(b);
    }
    const part = (ic: IconName) => { const v = h('b'); return { v, el: h('span', { class: 'link' }, icon(ic), v) }; };
    const a = part('log'), b = part('plank'), c = part('coin');
    const tip = h('p', { class: 'tip' });
    this.chain = {
      root: h('div', { class: 'chain card' }, h('div', { class: 'links' }, a.el, h('i', { class: 'arrow' }), b.el, h('i', { class: 'arrow' }), c.el), tip),
      parts: { bois: a.v, planches: b.v, vente: c.v }, tip,
    };
    const list = h('div', { class: 'list' });
    for (const p of PRODUCERS) {
      const row = this.row(`producer:${p.id}`, () => this.attempt(row, () => this.game.buyProducer(p.id, this.quantity(p.id))));
      setText(row.title, p.name);
      row.root.dataset.id = p.id;
      this.producers.set(p.id, row);
      list.append(row.root);
    }
    const stocks = h('div', { class: 'list' });
    for (const d of STORAGES) {
      const row = this.row(`storage:${d.id}`, () => this.attempt(row, () => this.game.buyStorage(d.id, this.storageQuantity(d.id))));
      setText(row.title, d.name);
      row.root.dataset.id = `stock-${d.id}`;
      this.storages.set(d.id, row);
      stocks.append(row.root);
    }
    return h('div', {}, seg, this.chain.root, list, h('h3', {}, 'Stocks'), h('p', { class: 'hint' }, 'Un stock plein bloque l\'étape d\'avant. La hache, les scieries et les camions ajoutent aussi de la place.'), stocks);
  }

  private buildTools(): HTMLElement {
    this.axe.root.classList.add('featured');
    const list = h('div', { class: 'list' });
    for (const u of [...UPGRADES].sort((x, y) => x.cost - y.cost)) {
      const row = this.row(`prop:${u.id}`, () => this.attempt(row, () => this.game.buyUpgrade(u.id)));
      setText(row.title, u.name); setText(row.line, effectText(u.effect));
      row.root.dataset.id = u.id;
      this.upgrades.set(u.id, row);
      list.append(row.root);
    }
    return h('div', {}, h('h3', {}, 'Hache'), this.axe.root, h('h3', {}, 'Améliorations'), list, this.emptyUpgrades, this.nextUpgrades, this.ownedTitle, this.owned);
  }

  private buildForest(): HTMLElement {
    const zones = h('div', { class: 'list' });
    for (const z of ZONES) {
      const row = this.row(`tree:${z.id}`, () => {
        if (this.game.state.zones.includes(z.id)) this.hooks.focusZone(z.id);
        else this.attempt(row, () => this.game.buyZone(z.id));
      });
      setText(row.title, z.name);
      row.root.dataset.id = z.id;
      this.zones.set(z.id, row);
      zones.append(row.root);
    }
    setText(this.nursery.title, 'Pépinière');
    this.nursery.root.dataset.id = 'pepiniere';

    const text = h('p'), bar = h('i'), gain = h('b', { class: 'gain' }), seeds = h('span', { class: 'seeds' });
    const button = h('button', { class: 'big gold', type: 'button', click: () => this.hooks.prestige() }, 'Planter une nouvelle forêt');
    this.prestige = {
      text, bar, gain, button, seeds,
      card: h('div', { class: 'card prestige' }, h('div', { class: 'prestige-head' }, this.thumbs.image('seed:or'), h('div', {}, gain, seeds)), text, h('div', { class: 'bar gold' }, bar), button),
    };
    const perks = h('div', { class: 'list' });
    for (const p of PERKS) {
      const row = this.row('seed:or', () => this.attempt(row, () => this.game.buyPerk(p.id)));
      row.root.classList.add('perk');
      setText(row.title, p.name); setText(row.line, p.text);
      row.root.dataset.id = p.id;
      this.perks.set(p.id, row);
      perks.append(row.root);
    }
    this.perkBox = h('div', {}, h('h3', {}, 'Héritage'), h('p', { class: 'hint' }, 'Des atouts permanents, payés en graines. Le bonus de vos graines reste entier.'), perks);
    return h('div', {}, h('h3', {}, 'Zones'), zones, h('h3', {}, 'Replantation'), this.nursery.root, h('h3', {}, 'Nouvelle forêt'), this.prestige.card, this.perkBox);
  }

  private buildTrophies(): HTMLElement {
    const grid = h('div', { class: 'trophies' });
    for (const a of ACHIEVEMENTS) {
      const bar = h('i'), value = h('small');
      const root = h('div', { class: 'trophy' }, icon('trophy'), h('div', {}, h('strong', {}, a.name), value, h('div', { class: 'bar' }, bar)));
      this.achievements.set(a.id, { root, bar, value });
      grid.append(root);
    }
    const stats = h('dl', { class: 'stats card' });
    for (const [key, label] of [['taps', 'Coups de hache et arrosages'], ['felled', 'Arbres abattus'], ['tended', 'Pousses arrosées'], ['coins', 'Pièces gagnées en tout'], ['run', 'Pièces de cette forêt'], ['seeds', "Graines d'or gagnées"], ['prestiges', 'Forêts replantées'], ['time', 'Temps de jeu']] as const) {
      const v = h('dd');
      this.stats.set(key, v);
      stats.append(h('dt', {}, label), v);
    }
    return h('div', {}, this.achievementTitle, h('p', { class: 'hint' }, `Chaque succès augmente toute la production de ${formatPercent(ACHIEVEMENT_BONUS)}, pour toujours.`), grid, h('h3', {}, 'Carnet'), stats);
  }

  /* --------------------------------------------------------- Mise à jour */

  private quantity(id: ProducerId): number {
    if (this.amount !== 'max') return this.amount;
    return Math.max(1, maxAffordable(id, this.game.state.producers[id], this.game.state.coins));
  }
  private storageQuantity(id: StorageId): number {
    if (this.amount !== 'max') return this.amount;
    return Math.max(1, bulkAffordable(STORAGES.find((d) => d.id === id)!, this.game.state.storage[id], this.game.state.coins));
  }
  private price(row: Row, cost: number | null, coins: number, note = '', currency: 'coin' | 'seed' = 'coin'): void {
    const ok = cost !== null && coins >= cost;
    setClass(row.button, 'ready', ok);
    setClass(row.button, 'maxed', cost === null);
    setClass(row.root, 'can', ok);
    row.button.setAttribute('aria-disabled', String(!ok));
    const label = cost === null ? 'Max' : formatTidy(cost);
    if (row.cost.dataset.v !== label + currency) {
      row.cost.dataset.v = label + currency;
      row.cost.replaceChildren(...(cost === null ? [label] : [icon(currency), label]));
    }
    setText(row.note, note);
    setHidden(row.note, !note);
  }
  private progress(row: Row, k: number | null): void {
    setHidden(row.bar.parentElement!, k === null);
    if (k !== null) setVar(row.bar, '--k', String(Math.round(Math.min(1, Math.max(0, k)) * 200) / 200));
  }

  /** Amène la ligne d'un stock sous les yeux et la fait briller. */
  reveal(id: StorageId): void {
    const { root } = this.storages.get(id)!;
    root.scrollIntoView({ block: 'center' });
    replay(root, 'bought');
  }

  /** Y a-t-il quelque chose à acheter ou à prendre dans cet onglet ? */
  hasNews(tab: TabId): boolean {
    const g = this.game, s = g.state;
    if (tab === 'equipe') return PRODUCERS.some((p) => this.revealed(p.id) && s.coins >= producerCost(p.id, s.producers[p.id], 1)) || STORAGES.some((d) => g.isFull(d.id) && s.coins >= storageCost(d.id, s.storage[d.id]));
    if (tab === 'outils') {
      const axe = AXES[s.axe + 1];
      return (!!axe && s.coins >= axe.cost) || UPGRADES.some((u) => !s.upgrades.includes(u.id) && s.coins >= u.cost && isMet(s, u.requires));
    }
    if (tab === 'foret') {
      const z = nextZone(s);
      return (!!z && s.coins >= zoneCost(s, z.id)) || (this.nurseryVisible() && s.coins >= nurseryCost(s.nursery)) || g.canPrestige() || PERKS.some((p) => { const c = perkCost(s, p.id); return c !== null && s.seeds >= c; });
    }
    return false;
  }
  private revealed(id: ProducerId): boolean {
    const s = this.game.state, p = PRODUCERS.find((x) => x.id === id)!;
    return s.producers[id] > 0 || s.run.coins >= p.cost * p.revealAt || s.seedsTotal > 0;
  }
  private nurseryVisible(): boolean { const s = this.game.state; return s.nursery > 0 || s.stats.coinsAllTime >= NURSERY.revealAtEarned; }

  update(tab: TabId): void {
    if (tab === 'equipe') this.updateTeam();
    else if (tab === 'outils') this.updateTools();
    else if (tab === 'foret') this.updateForest();
    else this.updateTrophies();
  }

  private updateTeam(): void {
    const s = this.game.state, r = this.game.rates;
    ([1, 10, 'max'] as const).forEach((a, i) => { const b = this.amountButtons[i]!; setClass(b, 'on', a === this.amount); b.setAttribute('aria-pressed', String(a === this.amount)); });
    const slow = bottleneck(r);
    setHidden(this.chain.root, slow === null);
    if (slow) {
      setText(this.chain.parts.bois, `${formatRate(r.wood)}/s`);
      setText(this.chain.parts.planches, `${formatRate(r.saw * r.plankYield)}/s`);
      setText(this.chain.parts.vente, `${formatRate(r.sell * r.plankPrice)}/s`);
      for (const k of ['bois', 'planches', 'vente'] as const) setClass(this.chain.parts[k].parentElement!, 'slow', k === slow);
      setText(this.chain.tip, slow === 'bois' ? 'Le bois manque : embauchez pour couper plus.'
        : slow === 'planches' ? (s.producers.scierie ? 'Le bois attend : ajoutez une scierie.' : 'Une scierie sciera le bois à votre place.')
          : s.producers.camion ? 'Les planches attendent : ajoutez un camion.' : 'Un camion vendra les planches à votre place.');
    }
    let teaser = false;
    for (const p of PRODUCERS) {
      const row = this.producers.get(p.id)!, n = s.producers[p.id];
      const seen = this.revealed(p.id);
      // Montre un seul producteur à venir, en silhouette.
      const hint = !seen && !teaser;
      if (!seen) teaser = true;
      setHidden(row.root, !seen && !hint);
      setClass(row.root, 'mystery', hint);
      if (hint) { setText(row.title, 'Bientôt'); setText(row.badge, ''); setText(row.line, 'Gagnez encore des pièces pour le découvrir.'); setText(row.sub, ''); this.progress(row, null); this.price(row, p.cost, -1); continue; }
      if (!seen) continue;
      setText(row.title, p.name);
      setText(row.badge, n > 0 ? String(n) : '');
      const unit = STAGE_UNIT[p.stage];
      setText(row.line, n > 0 ? `${formatRate(r.producers[p.id])} ${unit}` : p.text);
      const next = nextMilestone(n), prev = MILESTONES.filter((m) => m <= n).at(-1) ?? 0;
      setText(row.sub, n > 0 && next ? `×2 à ${next}` : '');
      this.progress(row, n > 0 && next ? (n - prev) / (next - prev) : null);
      const q = this.quantity(p.id);
      this.price(row, producerCost(p.id, n, q), s.coins, `Acheter ${q > 1 ? q : ''}`.trim());
    }
    for (const d of STORAGES) {
      const row = this.storages.get(d.id)!, level = s.storage[d.id], q = this.storageQuantity(d.id);
      const feeds = PRODUCERS.find((p) => p.id === d.feeds)!.plural.toLowerCase();
      setText(row.badge, level ? `Niv. ${level}` : '');
      setText(row.line, `Place\u00a0+${formatPercent(STORAGE.capacityPerLevel * q)}, ${feeds}\u00a0+${formatPercent(STORAGE.speedPerLevel * q)}`);
      setText(row.sub, d.id === 'bois' ? `Place pour ${formatNumber(r.woodCap)} bois` : `Place pour ${formatNumber(r.plankCap)} planches`);
      this.progress(row, this.game.fill(d.id));
      setClass(row.root, 'full', this.game.isFull(d.id));
      this.price(row, storageCost(d.id, level, q), s.coins, `Agrandir ${q > 1 ? q : ''}`.trim());
    }
  }

  private updateTools(): void {
    const s = this.game.state;
    const level = Math.min(s.axe + 1, AXES.length - 1), next = AXES[s.axe + 1];
    this.thumbs.assign(this.axe.img, `axe:${level}`);
    setText(this.axe.title, AXES[level]!.name);
    setText(this.axe.badge, next ? '' : 'Portée');
    setText(this.axe.line, next ? `Bois par coup ×${formatRate(next.power / AXES[s.axe]!.power)}${next.hitsSaved > AXES[s.axe]!.hitsSaved ? ', un coup de moins par arbre' : ''}` : AXES[level]!.text);
    setText(this.axe.sub, next ? `Actuelle : ${AXES[s.axe]!.name.toLowerCase()}` : '');
    this.progress(this.axe, null);
    this.price(this.axe, next?.cost ?? null, s.coins, next ? 'Forger' : '');

    let shown = 0;
    const locked: string[] = [];
    for (const u of [...UPGRADES].sort((x, y) => x.cost - y.cost)) {
      const row = this.upgrades.get(u.id)!, own = s.upgrades.includes(u.id), open = !own && isMet(s, u.requires);
      setHidden(row.root, !open);
      if (open) { shown++; this.progress(row, null); this.price(row, u.cost, s.coins, 'Installer'); }
      else if (!own && locked.length < 3) locked.push(u.id);
    }
    setHidden(this.emptyUpgrades, shown > 0);
    setText(this.emptyUpgrades, s.upgrades.length === UPGRADES.length ? 'Tout est installé. Votre village est complet.' : s.upgrades.length ? 'Tout est installé pour le moment. La suite arrive quand votre équipe grandit.' : 'Les premières améliorations arrivent avec une meilleure hache et une équipe.');
    const nextKey = locked.join();
    if (nextKey !== this.nextKey) {
      this.nextKey = nextKey;
      this.nextUpgrades.replaceChildren(...locked.map((id) => { const u = UPGRADES.find((x) => x.id === id)!; return h('div', { class: 'locked' }, icon('lock'), h('span', {}, h('b', {}, u.name), requirementText(u.requires))); }));
    }
    const ownedKey = s.upgrades.join();
    if (ownedKey !== this.ownedKey) {
      this.ownedKey = ownedKey;
      setHidden(this.ownedTitle, !s.upgrades.length);
      this.owned.replaceChildren(...s.upgrades.map((id) => { const u = UPGRADES.find((x) => x.id === id)!; const label = `${u.name} : ${effectText(u.effect)}`; return h('span', { class: 'chip', title: label, role: 'img', 'aria-label': label }, this.thumbs.image(`prop:${id}`)); }));
    }
    if (!s.upgrades.length) setHidden(this.ownedTitle, true);
  }

  private updateForest(): void {
    const g = this.game, s = g.state, next = nextZone(s);
    for (const z of ZONES) {
      const row = this.zones.get(z.id)!, open = s.zones.includes(z.id), sp = speciesOf(z.id);
      const isNext = next?.id === z.id;
      setClass(row.root, 'mystery', !open && !isNext);
      setText(row.badge, '');
      setText(row.line, open ? `${sp.name} : ${formatRate(g.woodPerHit(z.id))} bois par coup` : isNext ? `${sp.name} : bois par coup ×${String(sp.wood).replace('.', ',')}` : 'Ouvrez d\'abord la zone précédente.');
      setText(row.sub, !open && isNext ? `Toute l'équipe +${formatPercent(z.production - 1)}` : open ? z.text : '');
      this.progress(row, null);
      if (open) {
        setClass(row.button, 'ready', false); setClass(row.button, 'go', true); setClass(row.button, 'maxed', false); setClass(row.root, 'can', false);
        row.button.setAttribute('aria-disabled', 'false');
        if (row.cost.dataset.v !== 'go') { row.cost.dataset.v = 'go'; row.cost.replaceChildren('Y aller'); }
        setHidden(row.note, true);
      } else { setClass(row.button, 'go', false); this.price(row, zoneCost(s, z.id), isNext ? s.coins : -1, 'Ouvrir'); }
    }
    const visible = this.nurseryVisible();
    setHidden(this.nursery.root, false);
    setClass(this.nursery.root, 'mystery', !visible);
    setText(this.nursery.badge, s.nursery ? `Niv. ${s.nursery}` : '');
    setText(this.nursery.line, visible ? `Repousse +${formatPercent(NURSERY.regrowthPerLevel)}, équipe +${formatPercent(NURSERY.productionPerLevel)}` : 'Gagnez encore des pièces pour la découvrir.');
    setText(this.nursery.sub, s.nursery ? `Repousse actuelle ×${formatRate(g.rates.regrowth)}` : visible ? 'Replantez pour que les arbres repoussent plus vite.' : '');
    this.progress(this.nursery, null);
    this.price(this.nursery, nurseryCost(s.nursery), visible ? s.coins : -1, s.nursery ? 'Agrandir' : 'Ouvrir');

    const pending = g.pendingSeeds(), ready = g.canPrestige();
    const aim = Math.max(PRESTIGE.minSeeds, pending + 1), from = pending >= PRESTIGE.minSeeds ? coinsForSeeds(pending) : 0;
    setText(this.prestige.gain, pending > 0 ? `+${formatNumber(pending)} graine${pending > 1 ? 's' : ''} d'or` : "Graines d'or");
    setText(this.prestige.seeds, s.seedsTotal ? `${formatNumber(s.seeds)} à dépenser, bonus actuel ×${formatRate(seedMultiplier(s))}` : `Chaque graine : +${formatPercent(PRESTIGE.bonusPerSeed)} pour toujours`);
    setText(this.prestige.text, ready
      ? `Repartez de zéro avec un bonus permanent de ×${formatRate(seedMultiplier(s) + pending * PRESTIGE.bonusPerSeed)}. Prochaine graine à ${formatTidy(coinsForSeeds(aim))} pièces gagnées.`
      : `Il faut au moins ${PRESTIGE.minSeeds} graines. Gagnées dans cette forêt : ${formatNumber(s.run.coins)} pièces sur ${formatTidy(coinsForSeeds(PRESTIGE.minSeeds))}.`);
    setVar(this.prestige.bar, '--k', String(Math.round(Math.min(1, ready ? (s.run.coins - from) / (coinsForSeeds(aim) - from) : (Math.log10(1 + s.run.coins) / Math.log10(1 + coinsForSeeds(aim))) ** 4) * 200) / 200));
    setClass(this.prestige.button, 'ready', ready);
    this.prestige.button.disabled = !ready;
    setHidden(this.perkBox, s.seedsTotal === 0);
    for (const p of PERKS) {
      const row = this.perks.get(p.id)!;
      setText(row.badge, s.perks[p.id] ? `${s.perks[p.id]}/${p.costs.length}` : '');
      this.progress(row, null);
      this.price(row, perkCost(s, p.id), s.seeds, '', 'seed');
    }
  }

  private updateTrophies(): void {
    const s = this.game.state;
    setText(this.achievementTitle, `${s.achievements.length} sur ${ACHIEVEMENTS.length}`);
    for (const a of ACHIEVEMENTS) {
      const el = this.achievements.get(a.id)!, done = s.achievements.includes(a.id), v = Math.min(statValue(s, a.stat), a.target);
      setClass(el.root, 'done', done);
      setText(el.value, done || a.target <= 1 ? achievementText(a.stat, a.target) : `${goalValue(a.stat, v)} / ${achievementText(a.stat, a.target)}`);
      setHidden(el.bar.parentElement!, done);
      setVar(el.bar, '--k', String(Math.round((v / a.target) * 100) / 100));
    }
    const set = (k: string, v: string) => setText(this.stats.get(k)!, v);
    set('taps', formatNumber(s.stats.taps)); set('felled', formatNumber(s.stats.treesFelled)); set('tended', formatNumber(s.stats.treesTended));
    set('coins', formatNumber(s.stats.coinsAllTime)); set('run', formatNumber(s.run.coins)); set('seeds', formatNumber(s.seedsTotal));
    set('prestiges', formatNumber(s.stats.prestiges)); set('time', formatDuration(s.stats.playSeconds));
  }
}
