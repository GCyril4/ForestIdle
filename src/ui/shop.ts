import {
  ACHIEVEMENTS, ACHIEVEMENT_BONUS, AXES, FOREMEN, MILESTONES, NURSERY, OPERATORS, PERKS, PRESTIGE, PRODUCERS, RUSH, SAWMILL_STAGES, UPGRADES, WORKSHOP_MAX, WORKSHOPS, ZONES, type PerkId, type ProducerId, type Stage, type StationId, type WorkshopId, type ZoneId,
} from '../config/balance';
import type { Advice } from '../core/advice';
import {
  axeCost, bottleneck, coinsForSeeds, foremanCost, isMet, localTo, maxAffordable, nextMilestone, nextZone, nurseryCost, operatorCost, perkCost, producerCost, sawmillStage, seedMultiplier, speciesOf, statValue, upgradeCost, workshopCost, zoneCost, zoneDef,
} from '../core/economy';
import { formatDuration, formatNumber, formatPercent, formatRate, formatRatio, formatShare, formatTidy } from '../core/format';
import type { Game } from '../core/game';
import { kilnTier } from '../render/models/line';
import type { Thumbs } from '../render/thumbs';
import { h, replay, setClass, setHidden, setText, setVar } from './dom';
import { icon, type IconName } from './icons';
import { OrdersPanel } from './orders';
import { achievementText, effectText, goalValue, requirementText, STAGE_NAME, STAGE_UNIT, STATION, tried, workshopText } from './text';

export type TabId = 'equipe' | 'outils' | 'foret' | 'commandes' | 'succes';
export const TABS: readonly { id: TabId; name: string; icon: IconName; title: string }[] = [
  { id: 'equipe', name: 'Équipe', icon: 'team', title: 'Équipe' },
  { id: 'outils', name: 'Outils', icon: 'axe', title: 'Outils et améliorations' },
  { id: 'foret', name: 'Forêt', icon: 'forest', title: 'Forêt' },
  { id: 'commandes', name: 'Clients', icon: 'order', title: 'Commandes des clients' },
  { id: 'succes', name: 'Succès', icon: 'trophy', title: 'Succès' },
];

export interface ShopHooks { denied: () => void; prestige: () => void; focusZone: (id: ZoneId) => void }

interface Row { root: HTMLElement; title: HTMLElement; badge: HTMLElement; line: HTMLElement; sub: HTMLElement; bar: HTMLElement; button: HTMLButtonElement; cost: HTMLElement; note: HTMLElement; img: HTMLImageElement }
type Amount = 1 | 10 | 'max';

/** Un groupe de l'onglet Équipe : son maximum, ce qui passe vraiment, puis ses lignes. */
interface Group { root: HTMLElement; head: HTMLButtonElement; total: HTMLElement; now: HTMLElement; gives: HTMLElement; bar: HTMLElement; list: HTMLElement }
type GroupId = Stage | 'ateliers';
const GROUPS: readonly { id: GroupId; name: string; icon: IconName }[] = [
  { id: 'bois', name: 'Récolte', icon: 'axe' }, { id: 'planches', name: 'Transformation', icon: 'saw' }, { id: 'sechage', name: 'Séchage', icon: 'fire' },
  { id: 'vente', name: 'Transport', icon: 'truck' }, { id: 'ateliers', name: 'Ateliers', icon: 'coin' },
];

/** Un poste de la chaîne : on ne l'agrandit qu'après l'avoir fait tourner soi-même. */
const isPost = (id: ProducerId): id is StationId => id === 'scierie' || id === 'etuve' || id === 'camion';

/** Contenu des panneaux. Construit une fois, puis mis à jour sur place. */
export class Shop {
  readonly panels: Record<TabId, HTMLElement>;
  private amount: Amount = 1;
  private producers = new Map<ProducerId, Row>();
  private operators = new Map<StationId, Row>();
  private foremen = new Map<Stage, Row>();
  readonly orders: OrdersPanel;
  private workshops = new Map<WorkshopId, Row>();
  private nextWorkshops = h('div', { class: 'locked-list' });
  private nextWorkshopsKey = '-';
  private evolution = h('ol', { class: 'evolution', 'aria-label': 'Évolution de la scierie' });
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
  private gains = { root: h('div', { class: 'gains-card card' }), total: h('b'), detail: h('span', { class: 'sub' }), tip: h('p', { class: 'tip' }) };
  private groups = {} as Record<GroupId, Group>;
  private amountButtons: HTMLButtonElement[] = [];

  constructor(private game: Game, private thumbs: Thumbs, private hooks: ShopHooks) {
    this.axe = this.row('axe:1', () => this.attempt(this.axe, () => game.buyAxe()));
    this.nursery = this.row('nursery:7', () => this.attempt(this.nursery, () => game.buyNursery()));
    this.orders = new OrdersPanel(game, thumbs, hooks.denied);
    this.panels = { equipe: this.buildTeam(), outils: this.buildTools(), foret: this.buildForest(), commandes: this.orders.root, succes: this.buildTrophies() };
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
    const { root, total, detail, tip } = this.gains;
    root.append(h('div', { class: 'gains-top' }, h('span', {}, 'Vos gains'), total), detail, tip);
    for (const g of GROUPS) this.groups[g.id] = this.group(g.name, g.icon, g.id);
    for (const p of PRODUCERS) {
      const row = this.row(`producer:${p.id}`, () => this.attempt(row, () => this.game.buyProducer(p.id, this.quantity(p.id))));
      setText(row.title, p.name);
      row.root.dataset.id = p.id;
      this.producers.set(p.id, row);
      // L'opérateur d'un poste s'embauche juste au-dessus de sa ligne.
      const o = OPERATORS.find((x) => x.id === p.id);
      if (o) {
        const hire = this.row(`operator:${o.id}`, () => this.attempt(hire, () => this.game.hireOperator(o.id)));
        setText(hire.title, o.name); setText(hire.line, o.text);
        hire.root.dataset.id = `operateur-${o.id}`;
        this.operators.set(o.id, hire);
        this.groups[p.stage].list.append(hire.root);
      }
      this.groups[p.stage].list.append(row.root);
    }
    for (const f of FOREMEN) {
      const row = this.row('operator:scierie', () => this.attempt(row, () => (this.game.state.foremen[f.stage].hired ? this.game.rush(f.stage) : this.game.hireForeman(f.stage))));
      row.img.parentElement!.replaceChildren(icon('horn'));
      row.root.classList.add('foreman');
      row.root.dataset.id = `chef-${f.stage}`;
      setText(row.title, f.name);
      this.foremen.set(f.stage, row);
      this.groups[f.stage].list.append(row.root);
    }
    // Les allures de la scierie, sous sa ligne : on voit ce qui vient.
    SAWMILL_STAGES.forEach((st, i) => this.evolution.append(h('li', { title: st.name }, this.thumbs.image(`mill:${i + 1}`), h('span', {}, `Niv. ${st.level}`))));
    this.producers.get('scierie')!.root.after(this.evolution);

    const shops = this.groups.ateliers.list;
    for (const d of WORKSHOPS) {
      const row = this.row(`workshop:${d.id}`, () => this.attempt(row, () => this.game.buyWorkshop(d.id)));
      setText(row.title, d.name);
      row.root.dataset.id = d.id;
      this.workshops.set(d.id, row);
      shops.append(row.root);
    }
    shops.append(this.nextWorkshops);
    return h('div', {}, seg, root, ...GROUPS.map((g) => this.groups[g.id].root));
  }

  /** L'en-tête donne le total du groupe et replie ses lignes : tout replié, on compare les postes d'un coup d'œil. */
  private group(name: string, ic: IconName, id: GroupId): Group {
    const total = h('b'), now = h('span'), gives = h('span'), bar = h('i'), list = h('div', { class: 'list', id: `groupe-${id}` });
    const head = h('button', { class: 'group-head', type: 'button', 'aria-expanded': 'true', 'aria-controls': list.id, click: () => {
      const open = list.hidden;
      setHidden(list, !open);
      head.setAttribute('aria-expanded', String(open));
    } }, icon(ic), h('span', { class: 'group-text' }, h('span', { class: 'group-top' }, h('strong', {}, name), total), h('span', { class: 'bar' }, bar), now, gives), h('i', { class: 'chevron' }));
    const root = h('section', { class: 'group' }, head, list);
    root.dataset.group = id;
    return { root, head, total, now, gives, bar, list };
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
      const row = this.row(`tree:${z.species}`, () => {
        if (this.game.state.zones.includes(z.id)) this.hooks.focusZone(z.id);
        else this.attempt(row, () => this.game.buyZone(z.id));
      });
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
    return Math.max(1, maxAffordable(this.game.state, id, this.game.state.coins));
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

  /** Montre d'où viennent les pièces, en haut de l'onglet Équipe. */
  revealGains(): void {
    if (this.gains.root.hidden) return;
    this.gains.root.scrollIntoView({ block: 'center' });
    replay(this.gains.root, 'bought');
  }

  /** Montre la ligne d'un conseil : la déplie, la centre et l'entoure un moment. */
  point(a: Advice): void {
    const row = a.kind === 'axe' ? this.axe : a.kind === 'upgrade' ? this.upgrades.get(a.id) : a.kind === 'zone' ? this.zones.get(a.id as ZoneId) : a.kind === 'nursery' ? this.nursery
      : a.kind === 'workshop' ? this.workshops.get(a.id as WorkshopId) : a.kind === 'operator' ? this.operators.get(a.id as StationId) : a.kind === 'foreman' ? this.foremen.get(a.id as Stage) : this.producers.get(a.id as ProducerId);
    if (!row) return;
    const list = row.root.closest<HTMLElement>('.group .list');
    if (list?.hidden) list.closest('.group')!.querySelector<HTMLButtonElement>('.group-head')!.click();
    row.root.scrollIntoView({ block: 'center' });
    replay(row.root, 'advised');
  }
  /** Le meilleur conseil parmi ce que la boutique montre déjà : rien qui reste à découvrir. */
  pick(list: readonly Advice[]): Advice | null {
    return list.find((a) => (a.kind === 'producer' ? this.revealed(a.id as ProducerId) : a.kind === 'operator' ? this.hirable(a.id as StationId) : a.kind === 'foreman' ? this.foremanVisible(a.id as Stage) : a.kind !== 'nursery' || this.nurseryVisible())) ?? null;
  }
  static tabOf(a: Advice): TabId { return a.kind === 'axe' || a.kind === 'upgrade' ? 'outils' : a.kind === 'zone' || a.kind === 'nursery' ? 'foret' : 'equipe'; }

  /** Y a-t-il quelque chose à acheter ou à prendre dans cet onglet ? */
  hasNews(tab: TabId): boolean {
    const g = this.game, s = g.state;
    if (tab === 'equipe') return localTo(s, OPERATORS).some((o) => this.hirable(o.id) && s.coins >= operatorCost(s, o.id)) || localTo(s, PRODUCERS).some((p) => this.revealed(p.id) && s.coins >= producerCost(s, p.id)) || WORKSHOPS.some((d) => { const c = workshopCost(s, d.id); return c !== null && s.coins >= c && g.canOpen(d.id); });
    if (tab === 'outils') {
      const axe = axeCost(s);
      return (axe !== null && s.coins >= axe) || localTo(s, UPGRADES).some((u) => !s.upgrades.includes(u.id) && s.coins >= upgradeCost(s, u) && isMet(s, u.requires));
    }
    if (tab === 'foret') {
      const z = nextZone(s);
      return (!!z && s.coins >= zoneCost(s, z.id)) || (this.nurseryVisible() && s.coins >= nurseryCost(s)) || g.canPrestige() || PERKS.some((p) => { const c = perkCost(s, p.id); return c !== null && s.seeds >= c; });
    }
    if (tab === 'commandes') { const { active, offers } = s.orders; return active ? active.done >= active.amount : offers.length > 0; }
    return false;
  }
  private revealed(id: ProducerId): boolean {
    const s = this.game.state, p = PRODUCERS.find((x) => x.id === id)!;
    // Un poste entre dans la boutique une fois qu'on l'a fait tourner soi-même.
    if (isPost(id)) return this.tried(id);
    return s.producers[id] > 0 || s.run.coins >= producerCost(s, id) * p.revealAt || s.seedsTotal > 0;
  }
  private tried(id: StationId): boolean { const s = this.game.state; return s.operators[id] || tried(s, id); }
  private hirable(id: StationId): boolean { return !this.game.state.operators[id] && this.tried(id); }
  private nurseryVisible(): boolean { const s = this.game.state; return s.nursery > 0 || s.seedsTotal > 0 || s.stats.coinsAllTime >= NURSERY.revealAtEarned; }
  /** Un contremaître se présente quand sa paie approche. */
  private foremanVisible(stage: Stage): boolean { const s = this.game.state; return s.foremen[stage].hired || (this.revealed(stage === 'bois' ? 'apprenti' : STATION[stage]) && s.run.coins >= foremanCost(s, stage) * 0.3); }

  update(tab: TabId): void {
    if (tab === 'equipe') this.updateTeam();
    else if (tab === 'outils') this.updateTools();
    else if (tab === 'foret') this.updateForest();
    else if (tab === 'commandes') this.orders.update();
    else this.updateTrophies();
  }

  private updateTeam(): void {
    const s = this.game.state, r = this.game.rates;
    ([1, 10, 'max'] as const).forEach((a, i) => { const b = this.amountButtons[i]!; setClass(b, 'on', a === this.amount); b.setAttribute('aria-pressed', String(a === this.amount)); });
    for (const o of OPERATORS) {
      const row = this.operators.get(o.id)!;
      setHidden(row.root, !localTo(s, [o]).length || !this.hirable(o.id));
      this.progress(row, null);
      this.price(row, operatorCost(s, o.id), s.coins, 'Affecter');
    }
    this.updateForemen();
    let teaser = false;
    for (const p of PRODUCERS) {
      const row = this.producers.get(p.id)!, n = s.producers[p.id];
      if (!localTo(s, [p]).length) { setHidden(row.root, true); continue; }
      const seen = this.revealed(p.id);
      // Montre un seul producteur à venir, en silhouette.
      const hint = !seen && !teaser;
      if (!seen && isPost(p.id)) { setHidden(row.root, true); continue; }
      if (!seen) teaser = true;
      setHidden(row.root, !seen && !hint);
      setClass(row.root, 'mystery', hint);
      if (hint) { setText(row.title, 'Bientôt'); setText(row.badge, ''); setText(row.line, 'Gagnez encore des pièces pour le découvrir.'); setText(row.sub, ''); this.progress(row, null); this.price(row, producerCost(s, p.id), -1); continue; }
      if (!seen) continue;
      setText(row.title, p.name);
      setText(row.badge, n > 0 ? (p.leveled ? `Niv. ${n}` : String(n)) : '');
      const unit = STAGE_UNIT[p.stage];
      const rate = r.producers[p.id], part = rate / r.wood;
      setText(row.line, n > 0 ? `${formatRate(rate)} ${unit}${p.stage === 'bois' && part < 0.9995 ? ` (${formatShare(part)})` : ''}` : p.text);
      const next = nextMilestone(n), prev = MILESTONES.filter((m) => m <= n).at(-1) ?? 0;
      setText(row.sub, n > 0 ? `${formatRate(rate / n)} ${p.leveled ? 'par niveau' : 'chacun'}${next ? `, ×2 à ${next}` : ''}` : '');
      this.progress(row, n > 0 && next ? (n - prev) / (next - prev) : null);
      const q = this.quantity(p.id);
      this.price(row, producerCost(s, p.id, q), s.coins, `${p.leveled ? 'Améliorer' : 'Acheter'} ${q > 1 ? q : ''}`.trim());
    }
    const stage = sawmillStage(s.producers.scierie), mill = this.producers.get('scierie')!;
    this.thumbs.assign(mill.img, `mill:${stage}`);
    this.thumbs.assign(this.producers.get('etuve')!.img, `kiln:${kilnTier(s.producers.etuve)}`);
    setHidden(this.evolution, !this.revealed('scierie'));
    [...this.evolution.children].forEach((el, i) => { setClass(el, 'done', i < stage); setClass(el, 'on', i === stage - 1); setClass(el, 'next', i === stage); });

    const locked: string[] = [];
    for (const d of WORKSHOPS) {
      const row = this.workshops.get(d.id)!, level = s.workshops[d.id], open = this.game.canOpen(d.id);
      setHidden(row.root, !open);
      if (!open) { if (locked.length < 2) locked.push(d.id); continue; }
      const cost = workshopCost(s, d.id);
      setText(row.badge, level ? `${level}/${WORKSHOP_MAX}` : '');
      setText(row.line, level ? workshopText(d, level) : d.text);
      setText(row.sub, level ? `+${formatRate(this.game.workshopIncome(d.id))} pièces/s` : workshopText(d, 1));
      this.progress(row, level ? level / WORKSHOP_MAX : null);
      this.price(row, cost, s.coins, cost === null ? '' : level ? 'Agrandir' : 'Ouvrir');
    }
    this.updateGroups();
    const key = `${s.continent} ${locked.join()}`;
    if (key !== this.nextWorkshopsKey) {
      this.nextWorkshopsKey = key;
      this.nextWorkshops.replaceChildren(...locked.map((id) => { const d = WORKSHOPS.find((x) => x.id === id)!; return h('div', { class: 'locked' }, icon('lock'), h('span', {}, h('b', {}, d.name), requirementText(this.game.state, d.requires))); }));
    }
  }

  /**
   * Chaque en-tête donne le maximum du groupe, puis ce qui passe vraiment. Deux groupes voisins partagent une unité :
   * la récolte et la scierie se comparent en bois, la scierie et les camions en planches. Le groupe qui freine ressort.
   */
  private updateGroups(): void {
    const s = this.game.state, r = this.game.rates, { cut, sawn, dried, sold } = this.game.flow, slow = bottleneck(r), n = formatRate;
    const shops = WORKSHOPS.reduce((sum, d) => sum + this.game.workshopIncome(d.id), 0), planks = sold * r.plankPrice;
    const write = (id: GroupId, shown: boolean, max: string, use: number | null, now: string, gives = '') => {
      const g = this.groups[id];
      setHidden(g.root, !shown);
      if (!shown) return;
      setText(g.total, max); setText(g.now, now); setText(g.gives, gives);
      setHidden(g.gives, !gives);
      setHidden(g.bar.parentElement!, use === null);
      if (use !== null) setVar(g.bar, '--k', String(Math.round(Math.min(1, use) * 100) / 100));
      setClass(g.root, 'slow', id === slow);
    };
    const now = (v: number, max: number) => `En ce moment : ${n(v)}/s (${formatShare(Math.min(1, v / max))})`;
    write('bois', true, r.wood > 0 ? `max ${n(r.wood)} bois/s` : '', r.wood > 0 ? cut / r.wood : null,
      r.wood <= 0 ? 'Embauchez pour couper sans toucher les arbres.' : cut > r.wood * 1.03 ? `En ce moment : ${n(cut)}/s avec vos coups` : now(cut, r.wood));
    write('planches', this.revealed('scierie'), `max ${n(r.sawPower)} bois/s`, sawn / r.sawPower, now(sawn, r.sawPower),
      `Donne ${n(sawn * r.plankYield)} planches${r.drying ? ' humides' : ''}/s (${formatRatio(r.plankYield)} par bois)`);
    write('sechage', r.drying && this.revealed('etuve'), `max ${n(r.dryPower)} planches/s`, r.dryPower > 0 ? dried / r.dryPower : null, now(dried, r.dryPower || 1));
    write('vente', this.revealed('camion'), `max ${n(r.sellPower)} planches/s`, sold / r.sellPower, now(sold, r.sellPower),
      `Donne ${n(planks)} pièces/s (${formatRatio(r.plankPrice)} par planche)`);
    write('ateliers', true, shops > 0 ? `+${n(shops)} pièces/s` : '', null, 'Des pièces en plus, sans jamais ralentir la chaîne.');

    const c = this.gains, total = planks + shops;
    setHidden(c.root, slow === null);
    if (!slow) return;
    setText(c.total, `${n(total)} pièces/s`);
    setText(c.detail, shops > 0 ? `${n(planks)} des planches, ${n(shops)} des ateliers` : '');
    setText(c.tip, slow === 'bois' ? `La récolte freine : la scierie pourrait scier ${n(r.saw)} bois/s. Embauchez.`
      : slow === 'planches' ? (s.operators.scierie ? 'La transformation freine : améliorez la scierie.' : 'La scie attend un opérateur pour tourner sans vous.')
        : slow === 'sechage' ? (s.operators.etuve ? 'Le séchage freine : améliorez le séchoir.' : 'Le séchoir attend un opérateur pour chauffer sans vous.')
        : s.operators.camion ? 'Le transport freine : ajoutez un camion.' : 'Le camion attend un opérateur pour partir sans vous.');
  }

  private updateForemen(): void {
    const s = this.game.state;
    for (const f of FOREMEN) {
      const row = this.foremen.get(f.stage)!, st = s.foremen[f.stage];
      setHidden(row.root, !localTo(s, [f]).length || !this.foremanVisible(f.stage));
      setText(row.line, st.hired ? `Double ${STAGE_NAME[f.stage]} pendant ${formatDuration(RUSH.seconds)}` : f.text);
      setText(row.sub, st.hired ? '' : `À votre signal, il double ${STAGE_NAME[f.stage]} pendant ${formatDuration(RUSH.seconds)}.`);
      this.progress(row, !st.hired ? null : st.left > 0 ? st.left / RUSH.seconds : st.rest > 0 ? 1 - st.rest / RUSH.rest : null);
      if (!st.hired) { this.price(row, foremanCost(s, f.stage), s.coins, 'Embaucher'); continue; }
      const ready = this.game.canRush(f.stage), label = ready ? 'Accélérer' : `${formatDuration(Math.ceil(st.left > 0 ? st.left : st.rest))}`;
      setClass(row.button, 'ready', ready); setClass(row.button, 'maxed', false); setClass(row.root, 'can', ready);
      row.button.setAttribute('aria-disabled', String(!ready));
      if (row.cost.dataset.v !== label) { row.cost.dataset.v = label; row.cost.replaceChildren(label); }
      setText(row.note, ready ? '' : st.left > 0 ? 'En cours' : 'Repos'); setHidden(row.note, ready);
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
    this.price(this.axe, axeCost(s), s.coins, next ? 'Forger' : '');

    let shown = 0;
    const locked: string[] = [], here = localTo(s, UPGRADES);
    for (const u of [...UPGRADES].sort((x, y) => x.cost - y.cost)) {
      const row = this.upgrades.get(u.id)!, local = here.includes(u), own = s.upgrades.includes(u.id) || !local, open = !own && isMet(s, u.requires);
      setHidden(row.root, !open);
      if (open) { shown++; this.progress(row, null); this.price(row, upgradeCost(s, u), s.coins, 'Installer'); }
      else if (!own && locked.length < 3) locked.push(u.id);
    }
    setHidden(this.emptyUpgrades, shown > 0);
    setText(this.emptyUpgrades, s.upgrades.length === here.length ? 'Tout est installé. Votre village est complet.' : s.upgrades.length ? 'Tout est installé pour le moment. La suite arrive quand votre équipe grandit.' : 'Les premières améliorations arrivent avec une meilleure hache et une équipe.');
    const nextKey = `${s.continent} ${locked.join()}`;
    if (nextKey !== this.nextKey) {
      this.nextKey = nextKey;
      this.nextUpgrades.replaceChildren(...locked.map((id) => { const u = UPGRADES.find((x) => x.id === id)!; return h('div', { class: 'locked' }, icon('lock'), h('span', {}, h('b', {}, u.name), requirementText(this.game.state, u.requires))); }));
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
    for (const { id } of ZONES) {
      const z = zoneDef(s, id), row = this.zones.get(id)!, open = s.zones.includes(id), sp = speciesOf(s, id);
      setText(row.title, z.name);
      this.thumbs.assign(row.img, `tree:${z.species}`);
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
    this.price(this.nursery, nurseryCost(s), visible ? s.coins : -1, s.nursery ? 'Agrandir' : 'Ouvrir');

    const pending = g.pendingSeeds(), ready = g.canPrestige();
    const aim = Math.max(PRESTIGE.minSeeds, pending + 1), from = pending >= PRESTIGE.minSeeds ? coinsForSeeds(s, pending) : 0;
    setText(this.prestige.gain, pending > 0 ? `+${formatNumber(pending)} graine${pending > 1 ? 's' : ''} d'or` : "Graines d'or");
    setText(this.prestige.seeds, s.seedsTotal ? `${formatNumber(s.seeds)} à dépenser, bonus actuel ×${formatRate(seedMultiplier(s))}` : `Chaque graine : +${formatPercent(PRESTIGE.bonusPerSeed)} pour toujours`);
    setText(this.prestige.text, ready
      ? `Repartez de zéro avec un bonus permanent de ×${formatRate(seedMultiplier(s) + pending * PRESTIGE.bonusPerSeed)}. Prochaine graine à ${formatTidy(coinsForSeeds(s, aim))} pièces gagnées.`
      : `Il faut au moins ${PRESTIGE.minSeeds} graines. Gagnées dans cette forêt : ${formatNumber(s.run.coins)} pièces sur ${formatTidy(coinsForSeeds(s, PRESTIGE.minSeeds))}.`);
    setVar(this.prestige.bar, '--k', String(Math.round(Math.min(1, ready ? (s.run.coins - from) / (coinsForSeeds(s, aim) - from) : (Math.log10(1 + s.run.coins) / Math.log10(1 + coinsForSeeds(s, aim))) ** 4) * 200) / 200));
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
