import {
  ACHIEVEMENTS, AXES, BONUS, CHOP, CRAFT, OFFLINE, ORDERS, PRESTIGE, RUSH,
  type AchievementDef, type BonusId, type ContinentId, type GoalDef, type PerkId, type ProducerId, type Stage, type StationId, type StorageId, type WorkshopId, type ZoneId,
} from '../config/balance';
import { runChain, type Made } from './chain';
import {
  axeCost, computeRates, foremanCost, foremanDef, isMet, localPrice, localTo, nextZone, nurseryCost, operatorCost, operatorDef, perkCost, producerCost, producerDef, productOutput, rewardIncome, sawmillStage, seedsFor,
  speciesOf, statValue, steadyIncome, upgradeCost, upgradeDef, woodWorth, workshopCost, workshopDef, workshopGain, zoneCost, type Rates,
} from './economy';
import { drawOffers, ordersOpen } from './orders';
import { continentDef, createState, freshLand, giveFriends, hitsFor, landOf, STAGES, type GameState, type Land, type Order } from './state';

export type PurchaseKind = 'axe' | 'producer' | 'upgrade' | 'zone' | 'nursery' | 'workshop' | 'operator' | 'foreman' | 'perk' | 'continent';
/** Machines qu'on lance à la main pour quelques secondes. */
type MachineId = 'scierie' | 'etuve';

export interface GameEvents {
  /** wood : bois réellement rangé. full : une partie n'a pas trouvé de place. */
  chop: { zone: ZoneId; tree: number; wood: number; crit: boolean; felled: boolean; full: boolean };
  tend: { zone: ZoneId; tree: number };
  grown: { zone: ZoneId; tree: number };
  /** Le joueur lance lui-même un passage à la scie ou une fournée au séchoir. amount : bois ou planches à traiter. */
  start: { id: MachineId; amount: number };
  /** Ce passage est fini. coins : pièces tirées des restes par les ateliers. */
  saw: { wood: number; planks: number; coins: number };
  /** Cette fournée est sèche. */
  dry: { planks: number };
  /** Le joueur envoie lui-même le camion : la vente est faite au départ. */
  sell: { planks: number; coins: number };
  buy: { kind: PurchaseKind; id: string; count: number };
  /** La scierie change d'allure : 1 à 5. */
  evolve: { stage: number };
  goal: { goal: GoalDef; coins: number };
  achievement: { achievement: AchievementDef };
  bonusSpawn: { id: BonusId };
  bonusEnd: { id: BonusId };
  bonusTaken: { id: BonusId; coins: number; duration: number };
  /** Un contremaître lance un coup de collier. */
  rush: { stage: Stage };
  /** De nouveaux clients attendent une réponse. */
  offers: { count: number };
  /** La commande acceptée est prête : reste à la livrer. */
  orderReady: { order: Order };
  orderPaid: { order: Order };
  /** Le joueur vient d'arriver sur un autre continent. */
  travel: { id: ContinentId; first: boolean };
  prestige: { seeds: number };
  reset: Record<string, never>;
}

export interface OfflineReport {
  seconds: number; counted: number; efficiency: number; wood: number; planks: number; coins: number;
  /** Stock qui a arrêté l'équipe, quand le poste qui le vide n'a pas d'opérateur. */
  stopped: StorageId | null;
  /** Ce que les autres continents ont gagné dans leur propre caisse. */
  others: { id: ContinentId; coins: number }[];
}

const idle = () => ({ left: 0, rate: 0, done: 0 });
type Handler<K extends keyof GameEvents> = (payload: GameEvents[K]) => void;

/**
 * Règles du jeu. Aucune dépendance au DOM ni au rendu : le hasard et l'heure
 * viennent de l'extérieur, ce qui rend le tout testable et simulable.
 */
export class Game {
  state: GameState;
  private cached: Rates | null = null;
  private handlers = new Map<keyof GameEvents, Set<Handler<never>>>();
  private slowTimer = 0;
  /** Pièces gagnées automatiquement par seconde, mesurées puis lissées. */
  income = 0;
  /** Débits automatiques mesurés puis lissés : bois rangé, bois scié et planches vendues par seconde. */
  readonly flow = { cut: 0, sawn: 0, dried: 0, sold: 0 };
  /** Travail lancé à la main : secondes restantes, quantité par seconde, et ce qui est déjà fait. */
  private pass: Record<MachineId, { left: number; rate: number; done: number }> = { scierie: idle(), etuve: idle() };
  private trip = 0;
  /** Débits des continents où l'on n'est pas. */
  private away = new Map<ContinentId, Rates>();
  private awayTimer = 0;

  constructor(state?: GameState, private rng: () => number = Math.random) {
    this.state = state ?? createState(Date.now());
    if (this.state.bonusTimer <= 0 && !this.state.bonus) this.state.bonusTimer = BONUS.firstDelay;
  }

  on<K extends keyof GameEvents>(type: K, fn: Handler<K>): () => void {
    let set = this.handlers.get(type);
    if (!set) this.handlers.set(type, (set = new Set()));
    set.add(fn as Handler<never>);
    return () => set.delete(fn as Handler<never>);
  }

  private emit<K extends keyof GameEvents>(type: K, payload: GameEvents[K]): void {
    this.handlers.get(type)?.forEach((fn) => (fn as Handler<K>)(payload));
  }

  get rates(): Rates {
    return (this.cached ??= computeRates(this.state));
  }

  /** À appeler après toute modification directe de l'état. */
  invalidate(): void { this.cached = null; this.away.clear(); }

  load(state: GameState): void {
    this.state = state;
    this.invalidate();
    this.stopWork();
    this.emit('reset', {});
  }

  /* ------------------------------------------------------------- Temps */

  tick(dt: number): void {
    const s = this.state;
    if (!(dt > 0)) return;
    s.run.seconds += dt;
    s.stats.playSeconds += dt;

    const made = this.produce(dt);
    const k = Math.min(1, dt * 2);
    this.income += (made.coins / dt - this.income) * k;
    for (const key of ['cut', 'sawn', 'dried', 'sold'] as const) this.flow[key] += (made[key] / dt - this.flow[key]) * k;

    this.trip = Math.max(0, this.trip - dt);
    this.tickBoosts(dt);
    this.tickRushes(dt);
    this.tickTrees(dt);
    this.tickBonus(dt);
    this.tickOrders(dt);

    this.awayTimer += dt;
    if (this.awayTimer >= 1) { this.workAway(this.awayTimer); this.awayTimer = 0; }
    this.slowTimer -= dt;
    if (this.slowTimer <= 0) { this.slowTimer = 0.5; this.checkAchievements(); }
  }

  /**
   * La machine qui vide ce stock travaille-t-elle ? Comparé à ce qui peut lui arriver, pas à sa capacité :
   * une scierie bien plus rapide que la coupe garde un stock à zéro, mais elle tourne.
   */
  draining(id: StorageId): boolean {
    const { wood, saw, dry, sell, plankYield, drying } = this.rates;
    if (id === 'bois' && !saw) return this.pass.scierie.left > 0;
    if (id === 'humides' && !dry) return this.pass.etuve.left > 0;
    if (id === 'planches' && !sell) return false;
    const sawn = Math.min(saw, wood || saw);
    if (id === 'bois') return this.flow.sawn > sawn * 0.02;
    const dried = drying ? Math.min(dry, sawn * plankYield || dry) : sawn * plankYield;
    return id === 'humides' ? this.flow.dried > dried * 0.02 : this.flow.sold > Math.min(sell, dried || sell) * 0.02;
  }

  /** Pièces par seconde que rapporte un atelier en ce moment. */
  workshopIncome(id: WorkshopId): number {
    const r = this.rates, d = workshopDef(id), gain = workshopGain(d, this.state.workshops[id]) * r.plankPrice;
    if (d.source === 'planches') return this.flow.sold * gain;
    return (d.source === 'sciage' ? this.flow.sawn : r.wood) * r.plankYield * gain;
  }

  private stopWork(): void {
    this.income = this.flow.cut = this.flow.sawn = this.flow.dried = this.flow.sold = this.trip = 0;
    this.pass = { scierie: idle(), etuve: idle() };
  }

  /** Fait travailler le continent où l'on est pendant dt, avec ce que le joueur a lancé à la main. */
  private produce(dt: number): Made {
    const s = this.state, r = this.rates, { scierie, etuve } = this.pass;
    const hand = { saw: Math.min(dt, scierie.left) * scierie.rate, dry: Math.min(dt, etuve.left) * etuve.rate };
    const made = runChain(s, r, dt, hand);
    this.book(s, r, made);
    if (scierie.left > 0) this.advance('scierie', dt, Math.min(made.sawn, hand.saw));
    if (etuve.left > 0) this.advance('etuve', dt, Math.min(made.dried, hand.dry));
    return made;
  }

  /** Inscrit ce qu'un continent vient de produire : sa caisse, ses compteurs, sa commande et les statistiques. */
  private book(l: Land, r: Rates, m: Made): void {
    const { stats } = this.state, planks = m.sawn * r.plankYield;
    stats.woodAllTime += m.cut; stats.planksAllTime += planks; stats.soldAllTime += m.sold;
    l.made.sawn += m.sawn; l.made.dried += r.drying ? m.dried : 0; l.made.sold += m.sold;
    this.gainCoins(m.coins, l);
    this.fillOrder(l, r, m.sawn, m.sold, m.cut);
  }

  private advance(id: MachineId, dt: number, amount: number): void {
    const p = this.pass[id], r = this.rates;
    p.left -= dt;
    p.done += amount;
    if (p.left > 1e-9) return;
    p.left = 0;
    if (id === 'scierie') this.emit('saw', { wood: p.done, planks: p.done * r.plankYield, coins: p.done * r.residue });
    else this.emit('dry', { planks: p.done });
  }

  /** Range du bois coupé à la main. Renvoie ce qui a trouvé de la place. */
  private storeWood(n: number): number {
    const kept = Math.min(n, Math.max(0, this.rates.woodCap - this.state.wood));
    this.state.wood += kept;
    this.state.stats.woodAllTime += kept;
    return kept;
  }
  private gainCoins(n: number, l: Land = this.state): void {
    l.coins += n; l.run.coins += n; this.state.stats.coinsAllTime += n;
  }

  /* ----------------------------------------------------------- Continents */

  /** Un continent vu comme si on y était, sans montgolfière ni coup de collier. */
  private viewOf(id: ContinentId): GameState {
    return { ...this.state, ...this.state.lands[id]!, continent: id, boosts: { frenzy: 0, boost: 0 } };
  }
  /** Débits d'un continent quitté. Il tourne au ralenti : au même rendement qu'en l'absence du joueur. */
  ratesOf(id: ContinentId): Rates {
    let r = this.away.get(id);
    if (!r) this.away.set(id, (r = computeRates(this.viewOf(id))));
    return r;
  }
  /** Pièces par seconde qui arrivent dans la caisse d'un continent. */
  incomeOf(id: ContinentId): number {
    if (id === this.state.continent) return this.income;
    if (!this.state.lands[id]) return 0;
    const r = this.ratesOf(id);
    return steadyIncome(r) * r.offline;
  }
  /** Caisse d'un continent, ou null s'il n'est pas encore ouvert. */
  boxOf(id: ContinentId): number | null { return id === this.state.continent ? this.state.coins : this.state.lands[id]?.coins ?? null; }

  private workAway(seconds: number, steps = 1): void {
    for (const id of Object.keys(this.state.lands) as ContinentId[]) {
      const l = this.state.lands[id]!, r = this.ratesOf(id);
      for (let i = 0; i < steps; i++) this.book(l, r, runChain(l, r, (seconds / steps) * r.offline));
    }
  }

  /** Raison qui empêche d'ouvrir un continent, ou null si c'est possible. */
  canOpenContinent(id: ContinentId): boolean {
    const d = continentDef(id), box = d.from ? this.boxOf(d.from) : null;
    return !d.soon && this.boxOf(id) === null && box !== null && box >= d.entry;
  }
  /** Paie l'entrée avec la caisse du continent d'avant, puis s'y installe. */
  openContinent(id: ContinentId): boolean {
    if (!this.canOpenContinent(id)) return false;
    const s = this.state, d = continentDef(id), payer: Land = d.from === s.continent ? s : s.lands[d.from!]!;
    payer.coins -= d.entry;
    s.lands[id] = freshLand(id, s.perks);
    this.bought('continent', id);
    return this.travel(id);
  }
  travel(id: ContinentId): boolean {
    const s = this.state, next = s.lands[id];
    if (!next) return false;
    this.stopWork();
    for (const stage of STAGES) s.foremen[stage].left = 0;
    s.lands[s.continent] = landOf(s);
    delete s.lands[id];
    Object.assign(s, next);
    s.continent = id;
    s.boosts = { frenzy: 0, boost: 0 };
    s.bonus = null;
    this.invalidate();
    this.scheduleBonus();
    this.emit('travel', { id, first: next.run.seconds === 0 && next.made.replants === 0 });
    return true;
  }

  /* -------------------------------------------------------- Contremaîtres */

  hireForeman(stage: Stage): boolean {
    const f = this.state.foremen[stage], d = foremanDef(stage);
    if (f.hired || !localTo(this.state, [d]).length || !this.pay(foremanCost(this.state, stage))) return false;
    f.hired = true;
    return this.bought('foreman', stage);
  }
  canRush(stage: Stage): boolean { const f = this.state.foremen[stage]; return f.hired && f.left <= 0 && f.rest <= 0; }
  /** Coup de collier : l'étape accélère un moment, puis son chef se repose. */
  rush(stage: Stage): boolean {
    if (!this.canRush(stage)) return false;
    Object.assign(this.state.foremen[stage], { left: RUSH.seconds, rest: RUSH.rest });
    this.state.stats.rushes++;
    this.invalidate();
    this.emit('rush', { stage });
    return true;
  }
  private tickRushes(dt: number): void {
    for (const stage of STAGES) {
      const f = this.state.foremen[stage];
      if (f.left > 0) { f.left = Math.max(0, f.left - dt); if (f.left === 0) this.invalidate(); }
      else if (f.rest > 0) f.rest = Math.max(0, f.rest - dt);
    }
  }

  /* ------------------------------------------------------------ Commandes */

  private tickOrders(dt: number): void {
    const s = this.state, o = s.orders;
    if (o.active || !ordersOpen(s)) return;
    o.timer -= dt;
    if (o.timer > 0) return;
    o.offers = drawOffers(s, this.rates, this.rng);
    o.timer = o.offers.length ? ORDERS.refresh : 5;
    if (o.offers.length) this.emit('offers', { count: o.offers.length });
  }
  /** Accepte une offre. Une commande déjà commencée est abandonnée, sans pénalité. */
  acceptOrder(index: number): boolean {
    const o = this.state.orders, order = o.offers[index];
    if (!order) return false;
    o.offers = o.offers.filter((x) => x !== order);
    if (o.active) o.offers.push({ ...o.active, done: 0 });
    o.active = order;
    return true;
  }
  /** Rend la commande en cours : elle rejoint les offres. */
  dropOrder(): void {
    const o = this.state.orders;
    if (!o.active) return;
    o.offers.push({ ...o.active, done: 0 });
    o.active = null;
    o.timer = Math.max(o.timer, ORDERS.pause);
  }
  private fillOrder(l: Land, r: Rates, sawn: number, sold: number, cut: number): void {
    const a = l.orders.active;
    if (!a || a.done >= a.amount) return;
    a.done = Math.min(a.amount, a.done + productOutput(l, r, a.product, sawn, sold, cut));
    if (a.done >= a.amount && l === this.state) this.emit('orderReady', { order: a });
  }
  payOrder(): boolean {
    const s = this.state, { active } = s.orders;
    if (!active || active.done < active.amount) return false;
    const { type, value } = active.reward;
    if (type === 'coins') this.gainCoins(value);
    else if (type === 'boost') s.boosts.boost = Math.max(s.boosts.boost, value * this.rates.bonusDuration);
    else { s.seeds += value; s.seedsTotal += value; }
    s.orders = { offers: [], active: null, timer: ORDERS.pause };
    s.made.orders++;
    s.stats.orders++;
    this.invalidate();
    this.emit('orderPaid', { order: active });
    this.checkAchievements();
    return true;
  }

  /* ------------------------------------------------------- Horloges du jeu */

  private tickBoosts(dt: number): void {
    const b = this.state.boosts;
    if (b.frenzy > 0) { b.frenzy = Math.max(0, b.frenzy - dt); if (b.frenzy === 0) this.invalidate(); }
    if (b.boost > 0) { b.boost = Math.max(0, b.boost - dt); if (b.boost === 0) this.invalidate(); }
  }

  private tickTrees(dt: number): void {
    const s = this.state;
    for (const zone of s.zones) this.growZone(zone, (dt * this.rates.regrowth) / speciesOf(s, zone).regrow);
  }

  private growZone(zone: ZoneId, amount: number): void {
    const trees = this.state.trees[zone];
    for (let i = 0; i < trees.length; i++) {
      const t = trees[i]!;
      if (t.growth >= 1) continue;
      this.growTree(zone, i, amount);
    }
  }

  private growTree(zone: ZoneId, index: number, amount: number): void {
    const t = this.state.trees[zone][index]!;
    t.growth = Math.min(1, t.growth + amount);
    if (t.growth >= 1) {
      t.hp = hitsFor(this.state.continent, zone, this.state.axe);
      this.emit('grown', { zone, tree: index });
    }
  }

  private tickBonus(dt: number): void {
    const s = this.state;
    if (s.bonus) {
      s.bonus.left -= dt;
      if (s.bonus.left <= 0) {
        const { id } = s.bonus;
        s.bonus = null;
        this.scheduleBonus();
        this.emit('bonusEnd', { id });
      }
      return;
    }
    s.bonusTimer -= dt;
    if (s.bonusTimer <= 0) this.spawnBonus();
  }

  private scheduleBonus(): void {
    const { minDelay, maxDelay } = BONUS;
    this.state.bonusTimer = (minDelay + this.rng() * (maxDelay - minDelay)) / this.rates.bonusRate;
  }

  spawnBonus(force?: BonusId): void {
    const entries = Object.entries(BONUS.weights) as [BonusId, number][];
    let roll = this.rng() * entries.reduce((a, [, w]) => a + w, 0);
    let id = force ?? entries[0]![0];
    if (!force) for (const [k, w] of entries) { roll -= w; if (roll < 0) { id = k; break; } }
    this.state.bonus = { id, left: BONUS.lifetime };
    this.emit('bonusSpawn', { id });
  }

  takeBonus(): boolean {
    const s = this.state;
    if (!s.bonus) return false;
    const { id } = s.bonus;
    s.bonus = null;
    s.stats.bonuses++;
    let coins = 0, duration = 0;
    const r = this.rates;
    if (id === 'ecureuil') {
      const tapValue = this.woodPerHit(this.bestZone()) * woodWorth(r);
      coins = Math.ceil(Math.max(rewardIncome(r) * BONUS.squirrelSeconds, tapValue * BONUS.squirrelHits));
      this.gainCoins(coins);
    } else if (id === 'champignon') {
      duration = s.boosts.frenzy = BONUS.frenzyDuration * r.bonusDuration;
    } else {
      duration = s.boosts.boost = BONUS.boostDuration * r.bonusDuration;
    }
    this.scheduleBonus();
    this.invalidate();
    this.emit('bonusTaken', { id, coins, duration });
    return true;
  }

  /* -------------------------------------------------------- Actions tactiles */

  bestZone(): ZoneId { return this.state.zones[this.state.zones.length - 1]!; }

  /** Bois donné par un coup normal dans une zone. */
  woodPerHit(zone: ZoneId): number { return this.rates.tap * speciesOf(this.state, zone).wood; }

  /** Touche un emplacement : coupe un arbre adulte, soigne une pousse. */
  hit(zone: ZoneId, index: number): void {
    const s = this.state;
    const t = s.trees[zone]?.[index];
    if (!t || !s.zones.includes(zone)) return;
    s.stats.taps++;
    if (t.growth < 1) {
      s.stats.treesTended++;
      this.emit('tend', { zone, tree: index });
      this.growTree(zone, index, this.rates.tendSeconds / speciesOf(s, zone).regrow);
      return;
    }
    const crit = this.rng() < this.rates.critChance;
    t.hp -= crit ? 2 : 1;
    let wood = this.woodPerHit(zone) * (crit ? CHOP.critMultiplier : 1);
    const felled = t.hp <= 0;
    if (felled) {
      wood += this.woodPerHit(zone) * CHOP.fallBonusHits;
      t.growth = 0;
      t.hp = 0;
      s.stats.treesFelled++;
      s.made.felled++;
    }
    if (crit) s.stats.crits++;
    const kept = this.storeWood(wood);
    this.emit('chop', { zone, tree: index, wood: kept, crit, felled, full: kept < wood });
  }

  /** Remplissage d'un stock, de 0 à 1. Peut dépasser 1 juste après la fin d'un bonus. */
  fill(id: StorageId): number {
    const s = this.state, r = this.rates;
    return id === 'bois' ? s.wood / r.woodCap : id === 'humides' ? s.wet / r.wetCap : s.planks / r.plankCap;
  }
  isFull(id: StorageId): boolean { return this.fill(id) > 0.995; }

  /* ------------------------------------------------------ Postes de travail */

  /** Volume d'un passage à la scie, selon le bois et la place restante pour les planches. */
  sawBatch(): number {
    const r = this.rates, s = this.state;
    const cap = Math.max(this.woodPerHit(this.bestZone()) * CRAFT.sawHits, r.sawPower * CRAFT.sawSeconds);
    const room = Math.max(0, r.drying ? r.wetCap - s.wet : r.plankCap - s.planks) / r.plankYield;
    return Math.min(s.wood, Math.ceil(cap), room);
  }

  /** Planches d'une fournée au séchoir. */
  dryBatch(): number {
    const r = this.rates;
    if (!r.drying) return 0;
    const cap = Math.max(this.woodPerHit(this.bestZone()) * CRAFT.dryHits * r.plankYield, r.dryPower * CRAFT.drySeconds);
    return Math.min(this.state.wet, Math.ceil(cap), Math.max(0, r.plankCap - this.state.planks));
  }

  /** Planches emportées par un camion envoyé à la main. */
  sellBatch(): number {
    const r = this.rates;
    const cap = Math.max(this.woodPerHit(this.bestZone()) * CRAFT.tripHits * r.plankYield, r.sellPower * CRAFT.tripSeconds);
    return Math.min(this.state.planks, Math.ceil(cap));
  }

  /** Part du travail lancé à la main déjà faite, de 0 à 1, ou null si rien n'est en cours. */
  progress(id: StationId): number | null {
    const left = id === 'camion' ? this.trip : this.pass[id].left;
    return left > 0 ? 1 - left / { scierie: CRAFT.sawSeconds, etuve: CRAFT.drySeconds, camion: CRAFT.tripSeconds }[id] : null;
  }
  /** Le poste attend-il qu'on le touche ? Jamais s'il a un opérateur, s'il est occupé ou s'il n'a rien à traiter. */
  canWork(id: StationId): boolean {
    return !this.state.operators[id] && this.progress(id) === null && (id === 'scierie' ? this.sawBatch() : id === 'etuve' ? this.dryBatch() : this.sellBatch()) >= 1;
  }
  /** Le joueur fait lui-même le travail d'un poste. */
  work(id: StationId): boolean {
    if (!this.canWork(id)) return false;
    if (id === 'camion') { this.sendTruck(); return true; }
    const amount = id === 'scierie' ? this.sawBatch() : this.dryBatch(), seconds = id === 'scierie' ? CRAFT.sawSeconds : CRAFT.drySeconds;
    this.pass[id] = { left: seconds, rate: amount / seconds, done: 0 };
    this.emit('start', { id, amount });
    return true;
  }

  private sendTruck(): void {
    const planks = this.sellBatch(), s = this.state;
    this.trip = CRAFT.tripSeconds;
    s.planks -= planks;
    s.stats.soldAllTime += planks;
    s.made.sold += planks;
    const coins = planks * this.rates.salePrice;
    this.gainCoins(coins);
    this.fillOrder(s, this.rates, 0, planks, 0);
    this.emit('sell', { planks, coins });
  }

  /* ---------------------------------------------------------------- Achats */

  private pay(cost: number): boolean {
    if (this.state.coins < cost) return false;
    this.state.coins -= cost;
    return true;
  }

  private bought(kind: PurchaseKind, id: string, count = 1): true {
    this.invalidate();
    this.emit('buy', { kind, id, count });
    this.checkAchievements();
    return true;
  }

  buyAxe(): boolean {
    const cost = axeCost(this.state);
    if (cost === null || !this.pay(cost)) return false;
    this.state.axe++;
    return this.bought('axe', String(this.state.axe));
  }

  buyProducer(id: ProducerId, amount = 1): boolean {
    if (amount < 1 || !localTo(this.state, [producerDef(id)]).length) return false;
    const owned = this.state.producers[id];
    if (!this.pay(producerCost(this.state, id, amount))) return false;
    this.state.producers[id] = owned + amount;
    this.bought('producer', id, amount);
    const stage = sawmillStage(owned + amount);
    if (id === 'scierie' && stage > sawmillStage(owned)) this.emit('evolve', { stage });
    return true;
  }

  hireOperator(id: StationId): boolean {
    if (this.state.operators[id] || !localTo(this.state, [operatorDef(id)]).length || !this.pay(operatorCost(this.state, id))) return false;
    this.state.operators[id] = true;
    return this.bought('operator', id);
  }

  buyUpgrade(id: string): boolean {
    const u = upgradeDef(id);
    if (!u || !localTo(this.state, [u]).length || this.state.upgrades.includes(id) || !isMet(this.state, u.requires) || !this.pay(upgradeCost(this.state, u))) return false;
    this.state.upgrades.push(id);
    return this.bought('upgrade', id);
  }

  buyZone(id: ZoneId): boolean {
    if (nextZone(this.state)?.id !== id || !this.pay(zoneCost(this.state, id))) return false;
    this.state.zones.push(id);
    this.state.zone = id;
    return this.bought('zone', id);
  }

  buyNursery(): boolean {
    if (!this.pay(nurseryCost(this.state))) return false;
    this.state.nursery++;
    return this.bought('nursery', String(this.state.nursery));
  }

  buyWorkshop(id: WorkshopId): boolean {
    const cost = workshopCost(this.state, id);
    if (cost === null || !this.canOpen(id) || !this.pay(cost)) return false;
    this.state.workshops[id]++;
    return this.bought('workshop', id);
  }
  /** Un atelier ouvert le reste ; sinon sa condition doit être remplie. */
  canOpen(id: WorkshopId): boolean { return this.state.workshops[id] > 0 || isMet(this.state, workshopDef(id).requires); }

  buyPerk(id: PerkId): boolean {
    const s = this.state, cost = perkCost(s, id);
    if (cost === null || s.seeds < cost) return false;
    s.seeds -= cost;
    s.perks[id]++;
    if (id === 'amis') giveFriends(s, 1);
    if (id === 'outils') s.axe = Math.max(s.axe, Math.min(AXES.length - 1, s.perks.outils));
    return this.bought('perk', id);
  }

  selectZone(id: ZoneId): void {
    if (this.state.zones.includes(id)) this.state.zone = id;
  }

  /* -------------------------------------------------------------- Prestige */

  pendingSeeds(): number { return seedsFor(this.state, this.state.run.coins); }
  canPrestige(): boolean { return this.pendingSeeds() >= PRESTIGE.minSeeds; }

  prestige(): number {
    if (!this.canPrestige()) return 0;
    const s = this.state, seeds = this.pendingSeeds();
    s.seeds += seeds;
    s.seedsTotal += seeds;
    s.stats.prestiges++;
    // Seul le continent où l'on est repart de zéro ; ses objectifs et ses compteurs restent.
    Object.assign(s, freshLand(s.continent, s.perks), { goal: s.goal, made: { ...s.made, replants: s.made.replants + 1 } });
    s.boosts = { frenzy: 0, boost: 0 };
    s.bonus = null;
    s.bonusTimer = BONUS.firstDelay;
    this.stopWork();
    this.invalidate();
    this.checkAchievements();
    this.emit('prestige', { seeds });
    return seeds;
  }

  /* --------------------------------------------------- Objectifs et succès */

  currentGoal(): GoalDef | null { return continentDef(this.state.continent).goals[this.state.goal] ?? null; }

  goalProgress(): number {
    const g = this.currentGoal();
    return g ? Math.min(1, statValue(this.state, g.stat) / g.target) : 1;
  }

  goalReward(g: GoalDef): number {
    return Math.ceil(Math.max(localPrice(this.state, g.coins), g.seconds * rewardIncome(this.rates)));
  }

  claimGoal(): boolean {
    const g = this.currentGoal();
    if (!g || this.goalProgress() < 1) return false;
    const coins = this.goalReward(g);
    this.state.goal++;
    this.gainCoins(coins);
    this.emit('goal', { goal: g, coins });
    return true;
  }

  private checkAchievements(): void {
    const s = this.state;
    for (const a of ACHIEVEMENTS) {
      if (s.achievements.includes(a.id) || statValue(s, a.stat) < a.target) continue;
      s.achievements.push(a.id);
      this.invalidate();
      this.emit('achievement', { achievement: a });
    }
  }

  /* ------------------------------------------------------------ Hors ligne */

  /** Rattrape une absence. Renvoie un bilan si elle mérite un écran de retour. */
  catchUp(elapsed: number): OfflineReport | null {
    if (!(elapsed > 0.5)) return null;
    if (elapsed <= OFFLINE.graceSeconds) {
      for (let left = elapsed; left > 0; left -= 0.5) this.tick(Math.min(0.5, left));
      return null;
    }
    const s = this.state;
    const counted = Math.min(elapsed, OFFLINE.capSeconds);
    s.boosts = { frenzy: 0, boost: 0 };
    s.bonus = null;
    if (s.bonusTimer <= 0) this.scheduleBonus();
    for (const stage of STAGES) { const f = s.foremen[stage]; f.rest = Math.max(0, f.rest + f.left - elapsed); f.left = 0; }
    this.invalidate();
    const r = this.rates, efficiency = r.offline;
    const before = { wood: s.wood, planks: s.planks, coins: s.coins };
    const others = (Object.keys(s.lands) as ContinentId[]).map((id) => ({ id, coins: s.lands[id]!.coins }));
    for (let i = 0; i < OFFLINE.steps; i++) this.book(s, r, runChain(s, r, (counted / OFFLINE.steps) * efficiency));
    this.workAway(counted, OFFLINE.steps);
    this.tickTrees(counted);
    this.checkAchievements();
    return {
      seconds: elapsed, counted, efficiency,
      wood: s.wood - before.wood, planks: s.planks - before.planks, coins: s.coins - before.coins,
      stopped: r.saw === 0 && this.isFull('bois') ? 'bois' : r.drying && r.dry === 0 && this.isFull('humides') ? 'humides' : r.sell === 0 && this.isFull('planches') ? 'planches' : null,
      others: others.map(({ id, coins }) => ({ id, coins: s.lands[id]!.coins - coins })),
    };
  }
}
